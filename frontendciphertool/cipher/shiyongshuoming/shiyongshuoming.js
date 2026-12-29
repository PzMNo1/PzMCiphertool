(function () {
  const GUIDE_SETS = {
    mimaqu: {
      label: '经典区使用说明',
      steps: [
        {
          selector: '#sidebar',
          title: '展开侧边栏',
          body: '移动到左上角的“By泡面的面”入口，可以展开侧边栏，切换模块或使用侧边栏搜索。'
        },
        {
          selector: '#mimaqu #mainInput',
          title: '先输入待处理文本',
          body: '在这里输入明文或密文。经典区和现代区的主输入框会同步，输入后下方所有相关卡片会自动计算。'
        },
        {
          selector: '#quick-nav-container-mimaqu',
          title: '用搜索框快速定位卡片',
          body: '输入“凯撒”“摩尔斯”“栅栏”等关键词，可以直接跳到对应密码卡片，适合卡片较多时快速找工具。'
        },
        {
          selector: '#caesarShift',
          title: '调整卡片参数',
          body: '部分密码卡片有独立参数，例如凯撒偏移量、栅栏层数、维吉尼亚密钥。参数变化后结果会立即刷新。'
        },
        {
          selector: '#caesarResult',
          title: '查看加密和解密结果',
          body: '结果区域通常会同时显示加密和解密。你可以直接选中复制，也可以继续改输入或参数进行比对。'
        }
      ]
    },
    xiandaiqu: {
      label: '现代区使用说明',
      steps: [
        {
          selector: '#xiandaiqu #mainInput',
          title: '现代区同样从主输入开始',
          body: '这里主要处理哈希、HMAC 和 Enigma 等现代或复杂工具。输入框会和经典区保持同步。'
        },
        {
          selector: '#MD5Key',
          title: 'HMAC 需要填写密钥',
          body: 'MD5、SHA 系列卡片的密钥输入框用于生成 HMAC。只想看普通哈希时，关注结果里的哈希值即可。'
        },
        {
          selector: '#enigmaModel',
          title: 'Enigma 先选择机型',
          body: '选择机型后，转子、反射器、环位和插板配置会参与计算。修改任一配置都会重新生成结果。'
        },
        {
          selector: '#quick-nav-container-xiandaiqu',
          title: '现代区也支持快速搜索',
          body: '如果页面较长，直接搜索“SHA”或“Enigma”就能定位对应卡片。'
        }
      ]
    },
    fenxiqu: {
      label: '分析区使用说明',
      steps: [
        {
          selector: '#fenxiqu #mainInput',
          title: '分析区也从这个输入框开始',
          body: '这里放的是破译、索引、提取类工具。密文、题目原文、待处理条目都填在这里，三个区的输入框内容同步，在哪个区打字都一样。'
        },
        {
          selector: '#quick-nav-container-fenxiqu',
          title: '用搜索框快速定位工具',
          body: '输入“XOR”“频数”“Kasiski”“自动解码”“文件检查”等关键词，可以直接跳到对应工具卡片。'
        },
        {
          selector: '#fenxiqu .card[data-card-id]:not(.main-input)',
          title: '卡片只留参数和模式',
          body: '分析区的卡片不再各自带一个文本框：文本统一走上面的主输入，卡片里只留下拉框和数字输入这类参数。改了参数结果会立刻重算；图片和文件卡片直接在本地上传读取。'
        },
        {
          selector: '#freqResult',
          title: '结果跟着主输入一起刷新',
          body: '每张卡的结果区都跟着主输入重算，没有「点一下才算」的按钮。像频数分析、Kasiski 这类统计卡需要足够长的密文。'
        },
        {
          selector: '#autoDepth',
          title: '不知道是什么编码就先看「自动解码链」',
          body: '它会递归尝试 Base、URL、HTML、Unicode、摩尔斯、进制、ROT 等算子，并按可读性给候选排序、显示解码操作链；嵌套编码可以调高最多层数。'
        },
        {
          selector: '#anaFileInput',
          title: '文件检查在本地完成',
          body: '选择文件后会显示魔数/类型、熵、PNG/JPEG/ZIP 等元数据、尾部追加数据、Hex 预览和 Strings 片段。文件只在浏览器本地读取，不会上传。'
        },
        {
          selector: '#imgLsbSource',
          title: '图片 LSB 可以调来源和位序',
          body: '图片隐写支持单通道或 R→G→B / R→G→B→A 提取，可设置起始位、每通道位宽、字节位序和按行/按列扫描；提取结果最多保留设定的字符数。'
        }
      ]
    },
    zhishitupu: {
      label: '知识图谱使用说明',
      steps: [
        {
          selector: '#hud-panel',
          title: '先看右下角操作面板',
          body: '这里列出知识图谱的基础手势：左键拖拽旋转，右键拖拽平移，滚轮缩放，点击节点聚焦。'
        },
        {
          selector: '#graph-wrapper',
          title: '在图谱画布中浏览节点',
          body: '拖动和缩放可以观察整体关系。点击任意节点会让镜头聚焦到该节点，并根据当前阅览模式打开对应内容。'
        },
        {
          selector: '#zstp-import-btn',
          title: '导入项目生成图谱',
          body: '点击“项目导入”后选择本地项目文件夹，图谱会替换为该项目的目录和文件关系。文件只在浏览器本地读取。'
        },
        {
          selector: '#zstp-mode-switch',
          title: '切换节点点击后的阅览方式',
          body: '阅览代码会预览代码文件，阅览文档会预览文档文件，模型解释会把节点交给右下角 Agent 进行说明。'
        },
        {
          selector: '#cardSearch',
          title: '也可以用侧边栏搜索节点',
          body: '在左侧搜索框输入节点名、文件名或路径关键词并回车，知识图谱会尝试聚焦匹配节点。'
        }
      ]
    },
    agent: {
      label: 'Agent 使用说明',
      steps: [
        {
          selector: '#agent-orb',
          title: 'AgentMaster 悬浮球',
          body: '长按 AgentMaster 悬浮球可以切换其他模块。'
        },
        {
          selector: '#sidebar',
          title: 'M 侧边栏胶囊',
          body: '点击左上角的 M 胶囊可以展开侧边栏，切换其他模块、查看登录状态和搜索知识图谱。',
          hideBox: true
        },
        {
          selector: '#hcp-handle',
          title: '进入工程模式',
          body: '点击中间顶上的箭头可以进入工程模式，你可以在这里做 PPT、表格、建模、游戏等等。',
          hideBox: true
        },
        {
          selector: '#agent-plugin-btn',
          title: '插件切换',
          body: '可以在这里导入你的 Agent 插件。'
        },
        {
          selector: '.chat-sidebar',
          title: '聊天记录面板',
          body: '可以预览和查看这里的聊天记录。'
        }
      ]
    }
  };

  let guideEl;
  let shadeEl;
  let spotlightEl;
  let panelEl;
  let activeSet;
  let activeIndex = 0;
  let activeTarget;
  let revealedHistory = false;
  let revealedOrbRadial = false;

  function ensureGuideDom() {
    if (guideEl) return;

    guideEl = document.createElement('div');
    guideEl.id = 'cipherUsageGuide';
    guideEl.className = 'cipher-guide';
    guideEl.setAttribute('aria-hidden', 'true');
    guideEl.innerHTML = `
      <div class="cipher-guide-shade"></div>
      <div class="cipher-guide-spotlight"></div>
      <section class="cipher-guide-panel" role="dialog" aria-modal="true" aria-labelledby="cipherGuideTitle">
        <p class="cipher-guide-kicker"></p>
        <h3 class="cipher-guide-title" id="cipherGuideTitle"></h3>
        <p class="cipher-guide-body"></p>
        <div class="cipher-guide-actions">
          <button type="button" class="cipher-guide-btn cipher-guide-prev">上一步</button>
          <span class="cipher-guide-spacer"></span>
          <button type="button" class="cipher-guide-btn cipher-guide-skip">跳过</button>
          <button type="button" class="cipher-guide-btn primary cipher-guide-next">下一步</button>
        </div>
      </section>
    `;
    document.body.appendChild(guideEl);

    shadeEl = guideEl.querySelector('.cipher-guide-shade');
    spotlightEl = guideEl.querySelector('.cipher-guide-spotlight');
    panelEl = guideEl.querySelector('.cipher-guide-panel');
    // 指南面板内的点击不冒泡到全局：避免手机端“点击外部关闭聊天记录面板”等监听器
    // 在说明步骤临时展开聊天记录面板时把它重新收起。
    panelEl.addEventListener('click', function (event) {
      event.stopPropagation();
    });
    guideEl.querySelector('.cipher-guide-skip').addEventListener('click', closeGuide);
    guideEl.querySelector('.cipher-guide-prev').addEventListener('click', () => moveStep(-1));
    guideEl.querySelector('.cipher-guide-next').addEventListener('click', () => moveStep(1));
  }

  function getGuideIdFromButton(button) {
    if (button.dataset.guideId) return button.dataset.guideId;
    if (button.closest('#xiandaiqu')) return 'xiandaiqu';
    if (button.closest('#fenxiqu')) return 'fenxiqu';
    if (button.closest('#zhishitupu-content')) return 'zhishitupu';
    return 'mimaqu';
  }

  function openGuide(guideId) {
    const guideSet = GUIDE_SETS[guideId] || GUIDE_SETS.mimaqu;
    ensureGuideDom();
    activeSet = guideSet;
    activeIndex = 0;
    guideEl.classList.add('active');
    guideEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('cipher-guide-open');
    renderStep(true);
  }

  function closeGuide() {
    if (!guideEl) return;
    guideEl.classList.remove('active');
    guideEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('cipher-guide-open');
    clearActiveTarget();
    hideRevealedChatHistory();
    syncOrbRadialDemo(false);
  }

  function moveStep(offset) {
    if (!activeSet) return;
    const nextIndex = activeIndex + offset;
    if (nextIndex < 0) return;
    if (nextIndex >= activeSet.steps.length) {
      closeGuide();
      return;
    }
    activeIndex = nextIndex;
    renderStep(true);
  }

  function clearActiveTarget() {
    if (activeTarget) {
      activeTarget.classList.remove('cipher-guide-active-target');
      activeTarget = null;
    }
  }

  function syncOrbRadialDemo(open) {
    if (open) {
      if (revealedOrbRadial) return;
      window.dispatchEvent(new CustomEvent('pzm:orb-radial-demo', { detail: { open: true } }));
      revealedOrbRadial = true;
    } else if (revealedOrbRadial) {
      revealedOrbRadial = false;
      window.dispatchEvent(new CustomEvent('pzm:orb-radial-demo', { detail: { open: false } }));
    }
  }

  function hideRevealedChatHistory() {
    if (!revealedHistory) return;
    revealedHistory = false;
    document.querySelector('.chat-sidebar')?.classList.remove('active');
    document.getElementById('sidebar-toggle')?.classList.remove('active');
  }

  /**
   * 手机端聊天记录面板默认藏在屏幕外，说明到该步骤时临时展开；离开后收起。
   */
  function syncChatHistoryReveal(step) {
    const sidebar = document.querySelector('.chat-sidebar');
    if (!sidebar) return;
    if (step && step.selector === '.chat-sidebar') {
      if (revealedHistory) return;
      const rect = sidebar.getBoundingClientRect();
      const offscreen = rect.left >= window.innerWidth - 1 || rect.right <= 1;
      if (offscreen) {
        sidebar.classList.add('active');
        document.getElementById('sidebar-toggle')?.classList.add('active');
        revealedHistory = true;
        return;
      }
    }
    hideRevealedChatHistory();
  }

  /**
   * 找这一步要高亮的元素。
   */
  function findTarget(selector) {
    const all = Array.from(document.querySelectorAll(selector));
    if (!all.length) return null;
    const visible = all.filter(el => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    });
    // 优先取面积最大的那个：同名 id 里可见的那个才是用户正在看的目标
    return visible.sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    })[0] || null;
  }

  function renderStep(shouldScroll) {
    if (!activeSet || !guideEl) return;
    const step = activeSet.steps[activeIndex];
    syncChatHistoryReveal(step);
    const isOrbRadialDemo = step.selector === '#agent-orb';
    syncOrbRadialDemo(isOrbRadialDemo);
    const target = findTarget(step.selector);

    clearActiveTarget();
    const hideBox = Boolean(step.hideBox);
    activeTarget = target;
    if (activeTarget && !isOrbRadialDemo) activeTarget.classList.add('cipher-guide-active-target');
    if (shadeEl) shadeEl.style.background = '';
    // 第一步自动展示长按后的径向模块菜单，由径向菜单自带遮罩，不再叠加外层定位框。
    // hideBox：去掉外层大定位框（边框/发光），保留目标自身的高亮定位框与聚光区域。
    if (isOrbRadialDemo) {
      spotlightEl.style.display = 'none';
    } else {
      spotlightEl.style.display = '';
      spotlightEl.style.borderColor = hideBox ? 'transparent' : '';
      spotlightEl.style.boxShadow = hideBox
        ? '0 0 0 9999px rgba(0, 0, 0, 0.58)'
        : '';
    }

    panelEl.querySelector('.cipher-guide-kicker').textContent = `${activeSet.label} · ${activeIndex + 1}/${activeSet.steps.length}`;
    panelEl.querySelector('.cipher-guide-title').textContent = step.title;
    panelEl.querySelector('.cipher-guide-body').textContent = step.body;
    panelEl.querySelector('.cipher-guide-prev').disabled = activeIndex === 0;
    panelEl.querySelector('.cipher-guide-next').textContent = activeIndex === activeSet.steps.length - 1 ? '完成' : '下一步';

    if (target && shouldScroll) {
      if (getComputedStyle(target).position === 'fixed') {
        positionGuide();
      } else if (revealedHistory) {
        // 等待聊天记录面板滑入动画结束后再定位高亮框
        positionGuide();
        window.setTimeout(positionGuide, 380);
      } else {
        // 先同步定位一次，避免说明面板首次打开时在默认位置闪一下再跳走。
        positionGuide();
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        window.setTimeout(positionGuide, 260);
      }
    } else {
      positionGuide();
    }
  }

  function positionGuide() {
    if (!guideEl || !activeSet) return;
    const step = activeSet.steps[activeIndex];
    const target = findTarget(step.selector);
    const pad = 16;
    const gap = 14;
    const fallbackRect = {
      top: window.innerHeight / 2 - 40,
      left: window.innerWidth / 2 - 80,
      right: window.innerWidth / 2 + 80,
      bottom: window.innerHeight / 2 + 40,
      width: 160,
      height: 80
    };
    const rect = target ? target.getBoundingClientRect() : fallbackRect;
    const highlightPad = target ? 8 : 0;

    // 第一步展示径向模块菜单时，说明面板放在展开菜单上方（空间不足时改放左右侧），不遮挡菜单也不贴在页面顶部。
    if (step.selector === '#agent-orb') {
      const demoWidth = Math.min(360, window.innerWidth - pad * 2);
      panelEl.style.width = `${demoWidth}px`;
      void panelEl.offsetHeight;
      const demoHeight = panelEl.offsetHeight || 220;
      let minLeft = window.innerWidth;
      let minTop = window.innerHeight;
      let maxRight = 0;
      let maxBottom = 0;
      document.querySelectorAll('#agent-orb-radial .agent-orb-radial__item, #agent-orb-radial .agent-orb-radial__hint').forEach(node => {
        const r = node.getBoundingClientRect();
        if (!r.width && !r.height) return;
        minLeft = Math.min(minLeft, r.left);
        minTop = Math.min(minTop, r.top);
        maxRight = Math.max(maxRight, r.right);
        maxBottom = Math.max(maxBottom, r.bottom);
      });
      let top = pad;
      let left = Math.max(pad, (window.innerWidth - demoWidth) / 2);
      if (maxRight > 0 && maxBottom > 0) {
        const aboveTop = minTop - gap - demoHeight;
        if (aboveTop >= pad) {
          top = aboveTop;
          left = Math.max(pad, Math.min(
            minLeft + (maxRight - minLeft) / 2 - demoWidth / 2,
            window.innerWidth - demoWidth - pad
          ));
        } else {
          const sideTop = Math.max(pad, Math.min(
            (minTop + maxBottom) / 2 - demoHeight / 2,
            window.innerHeight - demoHeight - pad
          ));
          if (minLeft - gap - demoWidth >= pad) {
            left = minLeft - gap - demoWidth;
            top = sideTop;
          } else if (maxRight + gap + demoWidth <= window.innerWidth - pad) {
            left = maxRight + gap;
            top = sideTop;
          }
        }
      }
      panelEl.style.top = `${top}px`;
      panelEl.style.left = `${left}px`;
      return;
    }

    // 高亮框完整包住目标：贴边目标（顶部箭头、左上角胶囊）不再被视口边距裁掉。
    const spotTop = target ? Math.max(0, rect.top - highlightPad) : rect.top;
    const spotLeft = target ? Math.max(0, rect.left - highlightPad) : rect.left;
    const spotRight = target ? Math.min(window.innerWidth, rect.right + highlightPad) : rect.right;
    const spotBottom = target ? Math.min(window.innerHeight, rect.bottom + highlightPad) : rect.bottom;
    const spotWidth = Math.max(0, spotRight - spotLeft);
    const spotHeight = Math.max(0, spotBottom - spotTop);

    spotlightEl.style.top = `${spotTop}px`;
    spotlightEl.style.left = `${spotLeft}px`;
    spotlightEl.style.width = `${spotWidth}px`;
    spotlightEl.style.height = `${spotHeight}px`;

    const panelWidth = Math.min(360, window.innerWidth - pad * 2);
    panelEl.style.width = `${panelWidth}px`;
    void panelEl.offsetHeight;
    const panelHeight = panelEl.offsetHeight || 220;

    // 默认放在高亮框下方或上方，并留出间距，避免盖住目标本身。
    let top = spotBottom + gap;
    if (top + panelHeight > window.innerHeight - pad) {
      top = spotTop - panelHeight - gap;
    }
    if (top < pad) top = pad;

    let left = rect.left + rect.width / 2 - panelWidth / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - panelWidth - pad));

    const overlapsSpotlight = top < spotBottom && top + panelHeight > spotTop &&
      left < spotLeft + spotWidth && left + panelWidth > spotLeft;
    if (overlapsSpotlight) {
      const centeredTop = Math.max(pad, Math.min(
        rect.top + rect.height / 2 - panelHeight / 2,
        window.innerHeight - panelHeight - pad
      ));
      if (spotLeft - panelWidth - gap >= pad) {
        left = spotLeft - panelWidth - gap;
        top = centeredTop;
      } else if (spotLeft + spotWidth + gap + panelWidth <= window.innerWidth - pad) {
        left = spotLeft + spotWidth + gap;
        top = centeredTop;
      } else {
        top = pad;
      }
    }

    panelEl.style.top = `${top}px`;
    panelEl.style.left = `${left}px`;
  }

  document.addEventListener('click', function (event) {
    const button = event.target.closest('.usage-guide-btn, [data-guide-id]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    openGuide(getGuideIdFromButton(button));
  });

  document.addEventListener('keydown', function (event) {
    if (!guideEl || !guideEl.classList.contains('active')) return;
    if (!['Escape', 'ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') closeGuide();
    if (event.key === 'ArrowRight') moveStep(1);
    if (event.key === 'ArrowLeft') moveStep(-1);
  }, true);

  window.addEventListener('resize', positionGuide);
  window.addEventListener('scroll', positionGuide, true);
})();
