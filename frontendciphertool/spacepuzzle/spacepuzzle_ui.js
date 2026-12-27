// 空间类公共 UI 基座
// 放跨空间谜题复用的样式和轻量工具，具体谜题仍保留自己的棋盘/模型样式。
(function () {
    const BASE_STYLE_ID = 'space-puzzle-base-style';

    function injectStyles(id, cssText) {
        if (typeof document === 'undefined' || !id || document.getElementById(id)) return;
        const style = document.createElement('style');
        style.id = id;
        style.textContent = cssText;
        document.head.appendChild(style);
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function loadScripts(list, version = window.CIPHERTOOL_ASSET_VERSION || '20261228-01') {
        return Promise.all(list.map(src => new Promise(resolve => {
            const s = document.createElement('script');
            s.src = src + '?v=' + version;
            s.async = false;
            s.onload = s.onerror = resolve;
            document.body.appendChild(s);
        })));
    }

    const baseStyles = `
#spacepuzzle {
  width: 100%;
}

.space-workspace-container {
  display: none;
  padding-top: 4rem;
  margin-top: 2rem;
}

.space-workspace {
  display: none;
  gap: 2rem;
  flex-wrap: wrap;
  align-items: flex-start;
}

.space-control-panel {
  flex: 1;
  min-width: 320px;
  padding: 2rem;
  display: flex;
  flex-direction: column;
}

.space-back-btn {
  align-self: flex-start;
  width: auto;
  padding: 4px 15px;
  font-size: 0.85rem;
  margin: 0 0 1.25rem;
  min-height: 32px;
}

.space-title {
  margin-bottom: 0.4rem;
  font-size: 1.8rem;
  white-space: nowrap;
}

.space-subtitle {
  color: rgba(64, 224, 255, 0.72);
  font-size: 0.95rem;
  letter-spacing: 2px;
  margin-bottom: 1.2rem;
}

.space-formula-input {
  width: 100%;
  min-height: 92px;
  resize: vertical;
  margin-bottom: 1.2rem;
}

.space-action-grid {
  margin-bottom: 1.5rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.space-stats,
.space-solution-card,
.space-instructions {
  padding: 1rem;
  background: rgba(0, 0, 0, 0.4);
  border-left: 3px solid var(--neon-cyan);
  border-radius: 4px;
}

.space-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 0.7rem;
  margin-bottom: 1rem;
  font-size: 0.9rem;
}

.space-stats span {
  color: var(--neon-cyan);
  font-weight: 700;
  text-shadow: 0 0 5px var(--neon-cyan);
}

.space-solution-card {
  display: grid;
  gap: 0.8rem;
  margin-bottom: 1rem;
  overflow: hidden;
}

.space-solution-card .result {
  min-height: 46px;
  max-height: 92px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.space-instructions {
  opacity: 0.9;
  font-size: 0.85em;
}

.space-instructions h3 {
  margin-bottom: 0.8rem;
  color: var(--neon-cyan);
}

.space-instructions p {
  margin-bottom: 0.35rem;
}

.space-display-panel {
  flex: 2;
  min-width: 420px;
  padding: 2.4rem 2rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background:
    linear-gradient(135deg, rgba(64, 224, 255, 0.06), rgba(255, 255, 255, 0.03)),
    rgba(0, 0, 0, 0.22);
  overflow: hidden;
}

.space-cube-hud {
  width: min(520px, 100%);
  display: flex;
  justify-content: center;
  padding: 0.75rem 1rem;
  margin-bottom: 1.8rem;
  border: 1px solid rgba(64, 224, 255, 0.25);
  color: rgba(255, 255, 255, 0.82);
  background: rgba(0, 0, 0, 0.28);
  box-shadow: inset 0 0 20px rgba(64, 224, 255, 0.08);
}

.cube-drag-hint {
  margin: -0.8rem 0 1.2rem;
  color: rgba(64, 224, 255, 0.62);
  font-size: 0.82rem;
  letter-spacing: 1px;
}

.cube-step-panel {
  display: none;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 1px solid rgba(64, 224, 255, 0.22);
  background: rgba(0, 0, 0, 0.28);
  width: 100%;
  box-sizing: border-box;
}

.cube-step-reader {
  display: grid;
  grid-template-columns: minmax(68px, 0.75fr) minmax(118px, 1.5fr) minmax(68px, 0.75fr);
  gap: 0.7rem;
  align-items: center;
}

.cube-step-reader .cyber-button {
  min-width: 0;
  padding: 0.5rem 0.35rem;
  width: 100%;
}

.cube-step-current {
  min-height: 54px;
  display: grid;
  place-items: center;
  text-align: center;
  border: 1px solid rgba(64, 224, 255, 0.18);
  background: rgba(64, 224, 255, 0.05);
  color: rgba(255, 255, 255, 0.86);
}

.cube-step-bar {
  height: 4px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.cube-step-bar span {
  display: block;
  height: 100%;
  width: 0;
  background: linear-gradient(90deg, var(--neon-cyan), #ffffff);
  box-shadow: 0 0 12px var(--neon-cyan);
  transition: width 0.22s ease;
}

.cube-control-title {
  width: min(620px, 100%);
  margin-bottom: 0.8rem;
  color: rgba(255, 255, 255, 0.78);
  text-align: center;
  font-size: 0.86rem;
  letter-spacing: 2px;
}

.cube-move-spatial {
  width: min(620px, 100%);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-areas:
    ". top top ."
    "left front right back"
    ". bottom bottom .";
  gap: 0.7rem;
  align-items: stretch;
}

.cube-face-control {
  min-height: 96px;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 0.55rem;
  padding: 0.7rem;
  border: 1px solid rgba(64, 224, 255, 0.18);
  border-top-color: var(--face-color);
  background:
    linear-gradient(135deg, rgba(64, 224, 255, 0.08), rgba(255, 255, 255, 0.03)),
    rgba(0, 0, 0, 0.28);
  box-shadow:
    inset 0 0 18px rgba(64, 224, 255, 0.08),
    0 0 18px rgba(0, 0, 0, 0.18);
}

.cube-face-control-top {
  grid-area: top;
}

.cube-face-control-left {
  grid-area: left;
}

.cube-face-control-front {
  grid-area: front;
}

.cube-face-control-right {
  grid-area: right;
}

.cube-face-control-back {
  grid-area: back;
}

.cube-face-control-bottom {
  grid-area: bottom;
}

.cube-face-control-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
  padding-bottom: 0.45rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.cube-face-control-label span {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  color: #061016;
  background: var(--face-color);
  border-radius: 4px;
  font-weight: 900;
  box-shadow: 0 0 14px rgba(64, 224, 255, 0.24);
}

.cube-face-control-label small {
  color: rgba(255, 255, 255, 0.64);
  font-size: 0.72rem;
  white-space: nowrap;
}

.cube-face-control-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.45rem;
}

.cube-move-chip {
  min-width: 0;
  min-height: 34px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(255, 255, 255, 0.86);
  background: rgba(0, 0, 0, 0.32);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}

.cube-move-chip:hover {
  transform: translateY(-2px);
  border-color: var(--face-color);
  background: rgba(64, 224, 255, 0.12);
  box-shadow: 0 0 12px rgba(64, 224, 255, 0.24);
}

@media (max-width: 760px) {
  .space-workspace-container {
    padding-top: 0.25rem;
    margin-top: 0.5rem;
    padding-bottom: 7rem;
  }

  .space-workspace {
    gap: 0.75rem;
  }

  .space-control-panel,
  .space-display-panel {
    flex: 0 0 auto;
    min-width: 0;
    width: 100%;
    padding: 0.7rem;
  }

  .space-display-panel {
    padding: 0.8rem 0.65rem;
  }

  .space-back-btn {
    padding: 3px 10px;
    font-size: 0.78rem;
    min-height: 30px;
    margin: 0 0 0.5rem;
  }

  .space-title {
    width: auto;
    margin: 0 0 0.15rem;
    font-size: 1.1rem;
    line-height: 1.25;
    letter-spacing: 1.5px;
    white-space: normal;
    text-align: left;
  }

  .space-subtitle {
    font-size: 0.76rem;
    line-height: 1.4;
    letter-spacing: 1px;
    margin-bottom: 0.5rem;
  }

  .space-formula-input {
    min-height: 46px;
    padding: 0.5rem 0.6rem;
    margin-bottom: 0.5rem;
    font-size: 16px;
  }

  .space-action-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 0.6rem;
  }

  .space-workspace .cyber-button {
    min-height: 34px;
    padding: 4px 8px;
    font-size: 0.76rem;
    letter-spacing: 0.5px;
    top: 0;
  }

  .space-workspace .space-back-btn {
    min-height: 30px;
    padding: 3px 10px;
    font-size: 0.78rem;
    margin: 0 0 0.5rem;
  }

  .space-solution-card,
  .space-stats,
  .space-instructions {
    padding: 0.55rem 0.6rem;
  }

  .space-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.3rem 0.5rem;
    margin-bottom: 0.5rem;
    font-size: 0.76rem;
  }

  .space-solution-card {
    gap: 0.4rem;
    margin-bottom: 0.5rem;
  }

  .space-solution-card .result {
    min-height: 32px;
    max-height: 72px;
    padding: 0.45rem 0.5rem;
    font-size: 0.78rem;
  }

  .space-instructions {
    margin-top: 0.5rem;
    font-size: 0.78em;
  }

  .space-workspace .space-instructions > h3 {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0;
    font-size: 0.86rem;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
  }

  .space-workspace .space-instructions > h3::after {
    content: '展开';
    font-size: 0.7rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.72);
    flex-shrink: 0;
  }

  .space-workspace .space-instructions.is-expanded > h3 {
    margin-bottom: 0.45rem;
  }

  .space-workspace .space-instructions.is-expanded > h3::after {
    content: '收起';
  }

  .space-workspace .space-instructions > p {
    display: none;
  }

  .space-workspace .space-instructions.is-expanded > p {
    display: block;
  }

  .cube-step-panel {
    padding: 0.5rem;
    gap: 0.45rem;
  }

  .cube-step-reader {
    grid-template-columns: minmax(62px, 0.8fr) minmax(92px, 1.3fr) minmax(62px, 0.8fr);
    gap: 0.4rem;
  }

  .cube-step-reader .cyber-button {
    min-height: 32px;
    padding: 4px 6px;
    font-size: 0.72rem;
  }

  .cube-step-current {
    min-height: 38px;
    font-size: 0.78rem;
  }

  .cube-move-spatial {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas:
      "top top"
      "left front"
      "right back"
      "bottom bottom";
  }

  .cube-face-control {
    min-height: 86px;
    padding: 0.6rem;
  }

  .cube-face-control-actions {
    gap: 0.35rem;
  }
}
`;

    const MOBILE_MEDIA = '(max-width: 760px)';

    function isMobileLayout() {
        return typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia(MOBILE_MEDIA).matches;
    }

    function syncInstructionHeadings(root = document) {
        const mobile = isMobileLayout();
        root.querySelectorAll('.space-instructions > h3').forEach(h3 => {
            if (!mobile) {
                h3.removeAttribute('role');
                h3.removeAttribute('tabindex');
                h3.removeAttribute('aria-expanded');
                return;
            }
            const box = h3.parentElement;
            h3.setAttribute('role', 'button');
            h3.setAttribute('tabindex', '0');
            h3.setAttribute('aria-expanded', String(Boolean(box && box.classList.contains('is-expanded'))));
        });
    }

    function toggleInstructionHeading(h3) {
        if (!isMobileLayout()) return;
        const box = h3 && h3.closest ? h3.closest('.space-instructions') : null;
        if (!box) return;
        const expanded = box.classList.toggle('is-expanded');
        h3.setAttribute('aria-expanded', String(expanded));
    }

    function initSpaceResponsiveUI() {
        if (typeof document === 'undefined' || initSpaceResponsiveUI.started) return;
        initSpaceResponsiveUI.started = true;
        document.addEventListener('click', event => {
            const h3 = event.target && event.target.closest ? event.target.closest('.space-instructions > h3') : null;
            if (h3) toggleInstructionHeading(h3);
        });
        document.addEventListener('keydown', event => {
            if ((event.key !== 'Enter' && event.key !== ' ') || !isMobileLayout()) return;
            const h3 = event.target && event.target.closest ? event.target.closest('.space-instructions > h3') : null;
            if (!h3) return;
            event.preventDefault();
            toggleInstructionHeading(h3);
        });
        const syncAll = () => syncInstructionHeadings(document);
        syncAll();
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            const media = window.matchMedia(MOBILE_MEDIA);
            if (typeof media.addEventListener === 'function') media.addEventListener('change', syncAll);
            else if (typeof media.addListener === 'function') media.addListener(syncAll);
        }
        if (typeof MutationObserver !== 'undefined' && document.body) {
            const observer = new MutationObserver(mutations => {
                let found = false;
                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== 1) continue;
                        if ((node.matches && node.matches('.space-instructions')) ||
                            (node.querySelector && node.querySelector('.space-instructions'))) {
                            found = true;
                            break;
                        }
                    }
                    if (found) break;
                }
                if (found) syncInstructionHeadings(document);
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSpaceResponsiveUI, { once: true });
        else initSpaceResponsiveUI();
    }

    window.SpacePuzzleUI = {
        injectStyles,
        setText,
        loadScripts
    };

    injectStyles(BASE_STYLE_ID, baseStyles);
})();

