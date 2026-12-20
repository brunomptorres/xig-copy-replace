const preferredDomains = {
  instagram: "n.zzinstagram.com",
  twitter: "fxtwitter.com",
};

// Instagram's "Copy link" now gives an /share/... URL that the embed fixer
// can't resolve, so we swap it for the post's real permalink. On a post or
// reel page that's the current URL; in the feed we remember which post the
// user last interacted with (e.g. clicked its share or "..." button).
const instagramPostPath = /\/(p|tv|reels?)\/(?!audio\/)([\w-]+)/;
const instagramShareUrl =
  /(?:https?:\/\/)?(?:www\.)?instagram\.com\/share\/[^\s?#]*(?:[?#]\S*)?/g;
const lastInstagramPostTTL = 5 * 60 * 1000;
let lastInstagramPost = null;

function instagramPermalink(path) {
  const match = path?.match(instagramPostPath);
  if (!match) {
    return null;
  }
  const type = match[1].startsWith("reel") ? "reel" : "p";
  return `https://www.instagram.com/${type}/${match[2]}`;
}

// Walk up from the clicked element to the nearest container that links to
// exactly one post: that's the post the click belongs to.
function findInstagramPost(element) {
  for (
    let node = element;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const links = node.querySelectorAll?.(
      'a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"], a[href*="/tv/"]',
    );
    if (!links?.length) {
      continue;
    }
    const permalinks = new Set(
      Array.from(links, (link) =>
        instagramPermalink(link.getAttribute("href")),
      ),
    );
    permalinks.delete(null);
    if (permalinks.size === 1) {
      return [...permalinks][0];
    }
    if (permalinks.size > 1) {
      return null;
    }
  }
  return null;
}

if (location.hostname.endsWith("instagram.com")) {
  document.addEventListener(
    "pointerdown",
    (event) => {
      const permalink = findInstagramPost(event.target);
      if (permalink) {
        lastInstagramPost = {
          permalink,
          element: event.target,
          time: Date.now(),
        };
      }
    },
    true,
  );
}

function resolveInstagramShareUrl() {
  if (
    lastInstagramPost &&
    lastInstagramPost.element.isConnected &&
    Date.now() - lastInstagramPost.time < lastInstagramPostTTL
  ) {
    return lastInstagramPost.permalink;
  }
  return instagramPermalink(location.pathname);
}

function replaceDomains(text) {
  let modifiedText;

  if (text.includes("instagram.com/share/")) {
    const permalink = resolveInstagramShareUrl();
    if (permalink) {
      text = text.replace(instagramShareUrl, permalink);
    }
  }

  if (text.includes("instagram.com")) {
    modifiedText = text
      .replace(
        /(?<![\w.-])(?:www\.)?instagram\.com/g,
        preferredDomains.instagram,
      )
      .replace(/\?.*$/, "");
  }

  if (text.includes("x.com") || text.includes("twitter.com")) {
    modifiedText = text
      .replace(
        /(?<![\w.-])(?:www\.|mobile\.)?(?:twitter|x)\.com/g,
        preferredDomains.twitter,
      )
      .replace(/\?.*$/, "");
  }

  return modifiedText ?? text;
}

// This script runs in the page's world, so keep the originals to write our
// own results without going through the patched versions below.
const clipboard = navigator.clipboard;
const originalWriteText = clipboard.writeText.bind(clipboard);
const originalWrite = clipboard.write.bind(clipboard);

function modifyClipboard(event) {
  event.preventDefault();

  let clipboardText = window.getSelection().toString();

  if (clipboardText === "") {
    clipboardText = window.location.href;
    if (
      !clipboardText.match(/(instagram|x|twitter)\.com\/.{1,15}\/status\/\d+/)
    ) {
      return;
    }
  }

  const finalClipboardText = replaceDomains(clipboardText);

  originalWriteText(finalClipboardText)
    .then(() => {
      console.log("Successfully modified clipboard: " + finalClipboardText);
    })
    .catch((error) => {
      console.error("Failed to modify clipboard: " + error);
    });
}

document.addEventListener("copy", modifyClipboard);

// The new X layout copies links through the async Clipboard API, which does
// not fire a "copy" event, so intercept those calls too.
clipboard.writeText = function (text) {
  return originalWriteText(replaceDomains(String(text)));
};

clipboard.write = function (items) {
  const modifiedItems = Array.from(items, (item) => {
    if (!item.types.includes("text/plain")) {
      return item;
    }
    const data = {};
    for (const type of item.types) {
      data[type] =
        type === "text/plain"
          ? item
              .getType(type)
              .then((blob) => blob.text())
              .then((text) => new Blob([replaceDomains(text)], { type }))
          : item.getType(type);
    }
    return new ClipboardItem(data);
  });
  return originalWrite(modifiedItems);
};
