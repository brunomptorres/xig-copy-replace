const preferredDomains = {
  instagram: "n.zzinstagram.com",
  twitter: "fxtwitter.com",
};

function replaceDomains(text) {
  let modifiedText;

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
