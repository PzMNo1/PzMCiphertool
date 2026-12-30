// 背景渐变遮罩与自定义背景
(function () {
  'use strict';

  var STORAGE_KEY = 'CIPHERTOOL_BG_MASK_V2';
  var LEGACY_STORAGE_KEY = 'CIPHERTOOL_BG_MASK';
  var CUSTOM_DB_NAME = 'CIPHERTOOL_CUSTOM_BG';
  var CUSTOM_STORE_NAME = 'backgrounds';
  var CUSTOM_KEY = 'current';
  var CUSTOM_MAX_EDGE = 2560;
  var CUSTOM_MAX_FILE_SIZE = 50 * 1024 * 1024;
  var CSS = '.bg-fx-mask{position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none;' +
    'background:' +
    'linear-gradient(90deg, rgba(0,0,0,0.50) 0%, rgba(0,0,0,0.30) 60%, rgba(0,0,0,0.16) 100%),' +
    'linear-gradient(180deg, rgba(0,0,0,0.50) 0%, rgba(0,0,0,0.26) 50%, rgba(0,0,0,0.16) 100%);}' +
    '@media (min-width:769px){body.has-custom-bg{background-image:var(--pz-custom-bg) !important;}}' +
    '@media (max-width:768px){body.has-custom-bg::before{background-image:var(--pz-custom-bg) !important;}}' +
    'body.has-custom-bg .wf-container{--wf-bg-photo:var(--pz-custom-bg) !important;}';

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

  var customUrl = '';
  var customInfo = null;
  var listeners = [];

  function getCustomState() {
    return {
      custom: !!customUrl,
      info: customInfo ? {
        name: customInfo.name || '',
        width: customInfo.width || 0,
        height: customInfo.height || 0,
        updatedAt: customInfo.updatedAt || 0
      } : null
    };
  }

  function notifyCustomChange() {
    var state = getCustomState();
    listeners.slice().forEach(function (fn) {
      try {
        fn(state);
      } catch (e) {}
    });
  }

  function openCustomDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('当前浏览器不支持保存背景'));
        return;
      }
      var request = indexedDB.open(CUSTOM_DB_NAME, 1);
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(CUSTOM_STORE_NAME)) db.createObjectStore(CUSTOM_STORE_NAME);
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(new Error('浏览器存储不可用')); };
      request.onblocked = function () { reject(new Error('浏览器存储不可用')); };
    });
  }

  function customDbGet() {
    return openCustomDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(CUSTOM_STORE_NAME, 'readonly');
        var req = tx.objectStore(CUSTOM_STORE_NAME).get(CUSTOM_KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(new Error('读取背景失败')); };
        tx.oncomplete = function () { db.close(); };
        tx.onabort = function () { db.close(); };
      });
    });
  }

  function customDbPut(record) {
    return openCustomDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(CUSTOM_STORE_NAME, 'readwrite');
        tx.objectStore(CUSTOM_STORE_NAME).put(record, CUSTOM_KEY);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(new Error('保存背景失败，请检查浏览器存储空间')); };
        tx.onabort = function () { db.close(); reject(new Error('保存背景失败，请检查浏览器存储空间')); };
      });
    });
  }

  function customDbDelete() {
    return openCustomDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(CUSTOM_STORE_NAME, 'readwrite');
        tx.objectStore(CUSTOM_STORE_NAME).delete(CUSTOM_KEY);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(new Error('恢复默认背景失败')); };
        tx.onabort = function () { db.close(); reject(new Error('恢复默认背景失败')); };
      });
    });
  }

  function applyCustom(record) {
    var nextUrl = record && record.blob ? URL.createObjectURL(record.blob) : '';
    if (customUrl) URL.revokeObjectURL(customUrl);
    customUrl = nextUrl;
    customInfo = record || null;
    if (nextUrl) {
      document.documentElement.style.setProperty('--pz-custom-bg', 'url("' + nextUrl + '")');
      document.body.classList.add('has-custom-bg');
    } else {
      document.documentElement.style.removeProperty('--pz-custom-bg');
      document.body.classList.remove('has-custom-bg');
    }
    notifyCustomChange();
  }

  function loadImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('图片读取失败，请选择 JPG/PNG/WebP 图片'));
      };
      img.src = url;
    });
  }

  function loadImageFile(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () {
        return loadImageElement(file);
      });
    }
    return loadImageElement(file);
  }

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    var binary = atob(parts[1] || '');
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: 'image/jpeg' });
  }

  function encodeBackground(source, width, height) {
    var scale = Math.min(1, CUSTOM_MAX_EDGE / Math.max(width, height));
    var targetW = Math.max(1, Math.round(width * scale));
    var targetH = Math.max(1, Math.round(height * scale));
    var canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    var ctx = canvas.getContext('2d');
    if (!ctx) return Promise.reject(new Error('图片处理失败'));
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);
    return new Promise(function (resolve, reject) {
      var finish = function (blob) {
        if (blob) resolve({ blob: blob, width: targetW, height: targetH });
        else reject(new Error('图片处理失败'));
      };
      if (!canvas.toBlob) {
        finish(dataUrlToBlob(canvas.toDataURL('image/jpeg', 0.86)));
        return;
      }
      canvas.toBlob(function (blob) {
        if (blob) {
          finish(blob);
          return;
        }
        canvas.toBlob(function (fallback) {
          finish(fallback);
        }, 'image/jpeg', 0.86);
      }, 'image/webp', 0.86);
    });
  }

  function setCustomFile(file) {
    if (!file) return Promise.reject(new Error('未选择图片'));
    if (!/^image\//i.test(file.type || '')) return Promise.reject(new Error('请选择图片文件'));
    if (file.size > CUSTOM_MAX_FILE_SIZE) return Promise.reject(new Error('图片过大，请选择 50MB 以内的图片'));
    return loadImageFile(file).then(function (source) {
      var width = source.width || source.naturalWidth || 0;
      var height = source.height || source.naturalHeight || 0;
      var closeSource = function () {
        if (typeof source.close === 'function') source.close();
      };
      if (!width || !height) {
        closeSource();
        throw new Error('图片读取失败，请选择 JPG/PNG/WebP 图片');
      }
      return encodeBackground(source, width, height).then(function (encoded) {
        closeSource();
        return encoded;
      }, function (error) {
        closeSource();
        throw error;
      });
    }).then(function (encoded) {
      var record = {
        blob: encoded.blob,
        name: file.name || '',
        width: encoded.width,
        height: encoded.height,
        updatedAt: Date.now()
      };
      return customDbPut(record).then(function () {
        applyCustom(record);
        return getCustomState();
      });
    });
  }

  function clearCustom() {
    applyCustom(null);
    return customDbDelete().catch(function () {});
  }

  var restorePromise = Promise.resolve();
  if (window.indexedDB) {
    restorePromise = customDbGet().then(function (record) {
      if (record && record.blob) applyCustom(record);
    }).catch(function () {});
  }

  window.PzBackground = {
    isCustom: function () { return !!customUrl; },
    getState: getCustomState,
    setCustomFile: setCustomFile,
    clearCustom: clearCustom,
    onChange: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    ready: function () { return restorePromise; }
  };
})();
