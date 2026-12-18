const CSS = `
.asset-warning{position:absolute;z-index:1;top:56px;left:10px;right:10px;margin:auto;width:fit-content;display:flex;align-items:center;gap:10px;
  max-width:calc(100% - 20px);max-height:calc(100% - 106px);overflow:auto;padding:3px 8px;border:1px solid rgba(255,200,120,.45);border-radius:7px;
  color:#f1e6d2;background:rgba(25,18,10,.92);font:12px/1.4 system-ui,sans-serif;pointer-events:auto}
.asset-warning button{flex:none;font:inherit;min-height:34px;padding:5px 9px;border:1px solid rgba(255,255,255,.3);border-radius:5px;
  color:inherit;background:transparent;cursor:pointer}
.asset-warning button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.asset-warning button:disabled{opacity:.6;cursor:wait}
`;

export function showAssetWarning(root, message, retry) {
  if (!document.getElementById('asset-warning-css')) {
    const style = document.createElement('style');
    style.id = 'asset-warning-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const note = document.createElement('div');
  note.className = 'asset-warning';
  note.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Retry';
  note.append(text, button);
  const clear = () => note.remove();
  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = 'Retrying…';
    retry();
  });
  root.appendChild(note);
  return clear;
}
