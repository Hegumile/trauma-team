const repo = "Hegumile/trauma-team";

export async function checkForUpdate(installed, notify = showUpdate) {
  let release;
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      signal: AbortSignal.timeout(6000),
      cache: "no-cache",
      referrerPolicy: "no-referrer"
    });
    if (!response.ok) return;
    release = await response.json();
  } catch {
    // Players can start offline.
    return;
  }
  if (release?.draft || release?.prerelease) return;
  const latest = /^v?(\d+\.\d+\.\d+)$/.exec(release?.tag_name)?.[1];
  if (latest && foundry.utils.isNewerVersion(latest, installed)) notify(installed, latest);
}

function showUpdate(installed, latest) {
  const notice = document.createElement("aside");
  notice.className = "lr-update-notice";
  notice.setAttribute("role", "alert");
  const link = document.createElement("a");
  link.href = `https://github.com/${repo}/releases/latest`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Voir sur GitHub";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Fermer";
  close.onclick = () => notice.remove();
  notice.append(`Trauma Team — Mise à jour disponible (v${installed} → v${latest})`, link, close);
  document.body.append(notice);
}
