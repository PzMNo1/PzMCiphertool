// 背景渐变遮罩
(function () {
  'use strict';

  var STORAGE_KEY = 'CIPHERTOOL_BG_MASK_V2';
  var LEGACY_STORAGE_KEY = 'CIPHERTOOL_BG_MASK';
  var CSS = '.bg-fx-mask{position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none;' +
    'background:' +
    'linear-gradient(90deg, rgba(0,0,0,0.50) 0%, rgba(0,0,0,0.30) 60%, rgba(0,0,0,0.16) 100%),' +
    'linear-gradient(180deg, rgba(0,0,0,0.50) 0%, rgba(0,0,0,0.26) 50%, rgba(0,0,0,0.16) 100%);}';

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // 自定义面板里的「背景遮罩」开关：默认开启，关闭状态持久化到 localStorage。
  // 旧键（首版偏好）的关闭记录不再生效并会被清理，确保升级后默认开启。
  var maskEnabled = true;
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    maskEnabled = localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch (e) {}

  var mask = document.createElement('div');
  mask.className = 'bg-fx-mask';
  if (!maskEnabled) mask.style.display = 'none';
  document.body.appendChild(mask);

  window.PzBackgroundMask = {
    isEnabled: function () {
      return maskEnabled;
    },
    setEnabled: function (enabled) {
      maskEnabled = !!enabled;
      mask.style.display = maskEnabled ? '' : 'none';
      try {
        localStorage.setItem(STORAGE_KEY, maskEnabled ? 'on' : 'off');
      } catch (e) {}
    }
  };
})();
