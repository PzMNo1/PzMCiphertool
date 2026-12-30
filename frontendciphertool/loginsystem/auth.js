/**
 * 登录系统逻辑
 * 包含 UI 生成、事件处理和后端 API 调用 (手机号版)
 */

(function() {
    // === 配置 ===
    const API_BASE = window.CIPHERTOOL_API_BASE || 'http://127.0.0.1:8080';
    const STORAGE_KEY = 'cipher_toolbox_user';

    // === 滑块验证码状态 ===
    let captcha = null;
    let captchaLoading = false;
    let captchaSubmitting = false;
    let captchaRequestSeq = 0;
    let pendingPhone = '';
    let captchaDragging = false;
    let captchaDragPointerId = null;
    let captchaDragStartX = 0;
    let captchaDragStartCss = 0;
    let captchaDragMaxCss = 0;
    let captchaDragOffsetCss = 0;

    // === HTML 模板 ===
    const modalHTML = `
        <div class="auth-modal-overlay" id="authModal" style="display: none;">
            <div class="auth-modal">
                <div class="auth-header">
                    <span>用户登录</span>
                    <button class="auth-close-btn" id="authClose">&times;</button>
                </div>
                <div class="auth-form">
                    <div class="auth-form-group">
                        <input type="tel" class="auth-input" id="authPhone" placeholder="请输入手机号" maxlength="11" inputmode="numeric" autocomplete="tel">
                    </div>
                    <div class="auth-form-group auth-code-container">
                        <input type="text" class="auth-input" id="authCode" placeholder="验证码" maxlength="6" inputmode="numeric" autocomplete="one-time-code">
                        <button class="auth-btn-code" id="authSendCode">获取验证码</button>
                    </div>
                    <button class="auth-btn-submit" id="authLoginBtn">登 录</button>
                    <div class="auth-message" id="authMessage"></div>
                </div>
            </div>
            <div class="auth-captcha-overlay" id="authCaptchaOverlay" hidden>
                <div class="auth-captcha-panel" role="dialog" aria-modal="true" aria-labelledby="authCaptchaTitle">
                    <div class="auth-captcha-head">
                        <span class="auth-captcha-title" id="authCaptchaTitle">安全验证</span>
                        <button type="button" class="auth-captcha-close" id="authCaptchaClose" aria-label="关闭验证">&times;</button>
                    </div>
                    <p class="auth-captcha-tip">拖动滑块，使拼图对齐缺口</p>
                    <div class="auth-captcha-stage" id="authCaptchaStage">
                        <img class="auth-captcha-bg" id="authCaptchaBg" alt="滑块验证背景" draggable="false">
                        <img class="auth-captcha-piece" id="authCaptchaPiece" alt="" draggable="false">
                        <div class="auth-captcha-loading" id="authCaptchaLoading">加载中…</div>
                    </div>
                    <div class="auth-captcha-track" id="authCaptchaTrack">
                        <div class="auth-captcha-fill" id="authCaptchaFill"></div>
                        <span class="auth-captcha-track-text" id="authCaptchaTrackText">向右拖动滑块</span>
                        <button type="button" class="auth-captcha-handle" id="authCaptchaHandle" aria-label="拖动滑块完成拼图">›</button>
                    </div>
                    <div class="auth-captcha-foot">
                        <span class="auth-captcha-error" id="authCaptchaError"></span>
                        <button type="button" class="auth-captcha-reload" id="authCaptchaReload">换一张</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    // === 初始化 ===
    function init() {
        if (document.querySelector('.auth-modal-overlay')) return; // 防止重复初始化
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        const saved = getUser();
        if (saved && !saved.phone) {
            localStorage.removeItem(STORAGE_KEY);
        }

        const sidebar = document.getElementById('sidebar');
        if (sidebar) {
            const btnContainer = document.createElement('div');
            btnContainer.id = 'authSidebarContainer';
            sidebar.appendChild(btnContainer);
            renderSidebarBtn();
        }
        bindEvents();
    }

    // === 渲染逻辑 ===
    function renderSidebarBtn() {
        const container = document.getElementById('authSidebarContainer');
        if (!container) return;
        const user = getUser();

        if (user) {
            container.innerHTML = `
                <div class="login-sidebar-btn" id="authLogoutBtn">
                    <div class="logout-icon"></div>
                    <span class="menu-text">退出登录 (${maskPhone(user.phone)})</span>
                </div>
            `;
            // 绑定退出事件
            document.getElementById('authLogoutBtn').addEventListener('click', handleLogout);
        } else {
            container.innerHTML = `
                <div class="login-sidebar-btn" id="authLoginTrigger">
                    <div class="login-icon"></div>
                    <span class="menu-text">登录 / 注册</span>
                </div>
            `;
            // 绑定打开 Modal 事件
            document.getElementById('authLoginTrigger').addEventListener('click', openModal);
        }
    }

    function maskPhone(phone) {
        const value = String(phone || '').replace(/\D/g, '');
        if (value.length !== 11) return phone || '';
        return value.slice(0, 3) + '****' + value.slice(7);
    }

    // === 事件绑定 ===
    function bindEvents() {
        const closeBtn = document.getElementById('authClose');
        const sendCodeBtn = document.getElementById('authSendCode');
        const loginBtn = document.getElementById('authLoginBtn');
        const accountInput = document.getElementById('authPhone');
        const captchaOverlay = document.getElementById('authCaptchaOverlay');
        const captchaCloseBtn = document.getElementById('authCaptchaClose');
        const captchaReloadBtn = document.getElementById('authCaptchaReload');
        const captchaHandle = document.getElementById('authCaptchaHandle');
        const inputs = document.querySelectorAll('.auth-input');

        // 关闭模态框
        if(closeBtn) closeBtn.addEventListener('click', closeModal);

        // 发送验证码（点击后才弹出滑块验证）
        if(sendCodeBtn) sendCodeBtn.addEventListener('click', handleSendCode);

        // 登录
        if(loginBtn) loginBtn.addEventListener('click', handleLogin);

        // 滑块验证码事件
        if(captchaCloseBtn) captchaCloseBtn.addEventListener('click', closeCaptchaOverlay);
        if(captchaReloadBtn) captchaReloadBtn.addEventListener('click', () => loadCaptcha(false));
        if(captchaOverlay) {
            captchaOverlay.addEventListener('click', (e) => {
                if (e.target === captchaOverlay) closeCaptchaOverlay();
            });
        }
        if(captchaHandle) {
            captchaHandle.addEventListener('pointerdown', handleCaptchaPointerDown);
            captchaHandle.addEventListener('pointermove', handleCaptchaPointerMove);
            captchaHandle.addEventListener('pointerup', handleCaptchaPointerUp);
            captchaHandle.addEventListener('pointercancel', handleCaptchaPointerCancel);
            captchaHandle.addEventListener('keydown', handleCaptchaKeyDown);
        }
        window.addEventListener('resize', handleCaptchaResize);

        // 账号输入时切换验证码/密码输入态
        if(accountInput) accountInput.addEventListener('input', syncSecretInputMode);

        // 输入框聚焦清除错误信息
        inputs.forEach(input => {
            input.addEventListener('focus', () => showMessage(''));
        });
    }

    // === 业务逻辑 ===
    function openModal() {
        const modal = document.getElementById('authModal');
        if (modal) {
            modal.style.display = 'flex'; // 先显示，再加 active
            // 强制重绘
            modal.offsetHeight;
            modal.classList.add('active');
            showMessage('');
        }
    }

    function closeModal() {
        const modal = document.getElementById('authModal');
        if (modal) {
            modal.classList.remove('active');
            closeCaptchaOverlay();
            setTimeout(() => {
                modal.style.display = 'none';
            }, 300); // 等待动画结束
        }
    }

    function handleSendCode() {
        const phoneInput = document.getElementById('authPhone');
        const phone = phoneInput ? phoneInput.value.trim() : '';
        const btn = document.getElementById('authSendCode');

        const phoneRegex = /^1[3-9]\d{9}$/;
        if (!phoneRegex.test(phone)) {
            showMessage('请输入有效的手机号', 'error');
            return;
        }
        if (btn && btn.disabled) return;

        showMessage('');
        openCaptchaOverlay(phone);
    }

    function openCaptchaOverlay(phone) {
        const overlay = document.getElementById('authCaptchaOverlay');
        if (!overlay) {
            showMessage('验证组件加载失败，请刷新页面重试', 'error');
            return;
        }
        pendingPhone = phone;
        overlay.hidden = false;
        setCaptchaError('');
        setCaptchaBusy(false);
        resetCaptchaSlider();
        loadCaptcha(false);
    }

    function closeCaptchaOverlay() {
        const overlay = document.getElementById('authCaptchaOverlay');
        if (!overlay) return;
        overlay.hidden = true;
        captchaRequestSeq++;
        captcha = null;
        captchaLoading = false;
        captchaSubmitting = false;
        pendingPhone = '';
        setCaptchaError('');
        resetCaptchaSlider();

        const bg = document.getElementById('authCaptchaBg');
        const piece = document.getElementById('authCaptchaPiece');
        const loading = document.getElementById('authCaptchaLoading');
        if (bg) {
            bg.removeAttribute('src');
            bg.style.visibility = 'hidden';
        }
        if (piece) {
            piece.removeAttribute('src');
            piece.style.display = 'none';
        }
        if (loading) {
            loading.hidden = false;
            loading.textContent = '加载中…';
        }
        const handle = document.getElementById('authCaptchaHandle');
        if (handle) {
            handle.disabled = true;
            handle.classList.remove('is-dragging');
            handle.style.left = '0px';
        }
        const reload = document.getElementById('authCaptchaReload');
        if (reload) reload.disabled = false;
        const close = document.getElementById('authCaptchaClose');
        if (close) close.disabled = false;
        const track = document.getElementById('authCaptchaTrack');
        if (track) track.classList.remove('is-busy');
    }

    function setCaptchaError(message) {
        const el = document.getElementById('authCaptchaError');
        if (el) el.textContent = message || '';
    }

    function resetCaptchaSlider() {
        captchaDragOffsetCss = 0;
        const handle = document.getElementById('authCaptchaHandle');
        const fill = document.getElementById('authCaptchaFill');
        const piece = document.getElementById('authCaptchaPiece');
        const trackText = document.getElementById('authCaptchaTrackText');
        if (handle) handle.style.left = '0px';
        if (fill) fill.style.width = '0px';
        if (piece) piece.style.left = '0px';
        if (trackText) trackText.style.opacity = '1';
    }

    function setCaptchaBusy(busy) {
        captchaSubmitting = busy;
        const handle = document.getElementById('authCaptchaHandle');
        if (handle) handle.disabled = busy || !captcha || captchaLoading;
        const reload = document.getElementById('authCaptchaReload');
        if (reload) reload.disabled = busy || captchaLoading;
        const close = document.getElementById('authCaptchaClose');
        if (close) close.disabled = busy;
        const track = document.getElementById('authCaptchaTrack');
        if (track) track.classList.toggle('is-busy', busy);
    }

    function loadImageElement(img, src) {
        return new Promise((resolve, reject) => {
            if (!img) {
                resolve();
                return;
            }
            img.onload = () => {
                img.onload = null;
                img.onerror = null;
                resolve();
            };
            img.onerror = () => {
                img.onload = null;
                img.onerror = null;
                reject(new Error('captcha image load failed'));
            };
            img.src = src;
            if (img.complete && img.naturalWidth > 0) {
                img.onload = null;
                img.onerror = null;
                resolve();
            }
        });
    }

    async function loadCaptcha(keepError) {
        const overlay = document.getElementById('authCaptchaOverlay');
        if (!overlay || overlay.hidden) return false;
        if (captchaLoading || captchaSubmitting) return false;

        const bg = document.getElementById('authCaptchaBg');
        const piece = document.getElementById('authCaptchaPiece');
        const loading = document.getElementById('authCaptchaLoading');
        const reload = document.getElementById('authCaptchaReload');
        const handle = document.getElementById('authCaptchaHandle');
        const seq = ++captchaRequestSeq;

        captchaLoading = true;
        captcha = null;
        if (!keepError) setCaptchaError('');
        if (reload) reload.disabled = true;
        if (handle) handle.disabled = true;
        if (loading) {
            loading.hidden = false;
            loading.textContent = '加载中…';
        }
        if (bg) bg.style.visibility = 'hidden';
        if (piece) piece.style.display = 'none';
        resetCaptchaSlider();
        captchaDragMaxCss = 0;

        try {
            const response = await fetch(`${API_BASE}/api/auth/captcha`, {
                method: 'GET',
                cache: 'no-store'
            });
            const result = await response.json();
            if (seq !== captchaRequestSeq) return false;
            if (!result.success || !result.data || !result.data.captchaId || !result.data.image || !result.data.pieceImage) {
                throw new Error(result.message || 'captcha load failed');
            }
            const data = result.data;
            await Promise.all([
                loadImageElement(bg, data.image),
                loadImageElement(piece, data.pieceImage)
            ]);
            if (seq !== captchaRequestSeq) return false;
            captcha = data;
            if (bg) bg.style.visibility = 'visible';
            if (piece) {
                piece.style.display = 'block';
                piece.style.left = '0px';
            }
            if (loading) loading.hidden = true;
            layoutCaptchaPiece(0);
            if (handle) handle.disabled = false;
            return true;
        } catch (error) {
            console.error('Captcha load error:', error);
            if (seq !== captchaRequestSeq) return false;
            captcha = null;
            if (bg) bg.style.visibility = 'hidden';
            if (piece) piece.style.display = 'none';
            if (loading) {
                loading.hidden = false;
                loading.textContent = '验证码加载失败';
            }
            setCaptchaError('验证码加载失败，请点击“换一张”重试');
            return false;
        } finally {
            if (seq === captchaRequestSeq) {
                captchaLoading = false;
                if (reload) reload.disabled = false;
                if (handle) handle.disabled = !captcha || captchaSubmitting;
            }
        }
    }

    function layoutCaptchaPiece(ratio) {
        if (!captcha) return;
        const bg = document.getElementById('authCaptchaBg');
        const piece = document.getElementById('authCaptchaPiece');
        const track = document.getElementById('authCaptchaTrack');
        const handle = document.getElementById('authCaptchaHandle');
        if (!bg || !piece || !track || !handle) return;

        const stageWidth = bg.clientWidth || captcha.imageWidth;
        const scale = stageWidth / captcha.imageWidth;
        const pieceSizeCss = captcha.pieceSize * scale;
        piece.style.width = `${pieceSizeCss}px`;
        piece.style.height = `${pieceSizeCss}px`;
        piece.style.top = `${captcha.pieceY * scale}px`;

        captchaDragMaxCss = Math.max(0, track.clientWidth - handle.offsetWidth);
        setCaptchaSlider(ratio);
    }

    function setCaptchaSlider(ratio) {
        if (!captcha) return;
        const bg = document.getElementById('authCaptchaBg');
        const piece = document.getElementById('authCaptchaPiece');
        const handle = document.getElementById('authCaptchaHandle');
        const fill = document.getElementById('authCaptchaFill');
        const trackText = document.getElementById('authCaptchaTrackText');
        if (!bg || !piece || !handle || !fill) return;

        const clamped = Math.min(Math.max(ratio, 0), 1);
        captchaDragOffsetCss = clamped * captchaDragMaxCss;
        const scale = (bg.clientWidth || captcha.imageWidth) / captcha.imageWidth;
        handle.style.left = `${captchaDragOffsetCss}px`;
        piece.style.left = `${(clamped * captcha.maxOffset) * scale}px`;
        fill.style.width = `${captchaDragOffsetCss + handle.offsetWidth / 2}px`;
        if (trackText) trackText.style.opacity = captchaDragOffsetCss > 8 ? '0' : '1';
    }

    function handleCaptchaResize() {
        const overlay = document.getElementById('authCaptchaOverlay');
        if (!overlay || overlay.hidden || !captcha) return;
        const ratio = captchaDragMaxCss > 0 ? captchaDragOffsetCss / captchaDragMaxCss : 0;
        layoutCaptchaPiece(ratio);
    }

    function handleCaptchaPointerDown(e) {
        if (!captcha || captchaLoading || captchaSubmitting) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        captchaDragging = true;
        captchaDragPointerId = e.pointerId;
        captchaDragStartX = e.clientX;
        captchaDragStartCss = captchaDragOffsetCss;
        const handle = e.currentTarget;
        handle.classList.add('is-dragging');
        try {
            handle.setPointerCapture(e.pointerId);
        } catch (err) {
            /* ignore */
        }
        e.preventDefault();
    }

    function handleCaptchaPointerMove(e) {
        if (!captchaDragging || e.pointerId !== captchaDragPointerId || captchaDragMaxCss <= 0) return;
        const dx = e.clientX - captchaDragStartX;
        const next = Math.min(Math.max(captchaDragStartCss + dx, 0), captchaDragMaxCss);
        setCaptchaSlider(next / captchaDragMaxCss);
    }

    function handleCaptchaPointerUp(e) {
        if (!captchaDragging || e.pointerId !== captchaDragPointerId) return;
        finishCaptchaDrag(e.pointerId, true);
    }

    function handleCaptchaPointerCancel(e) {
        if (!captchaDragging || e.pointerId !== captchaDragPointerId) return;
        finishCaptchaDrag(e.pointerId, false);
    }

    function finishCaptchaDrag(pointerId, shouldSubmit) {
        const handle = document.getElementById('authCaptchaHandle');
        captchaDragging = false;
        captchaDragPointerId = null;
        if (handle) {
            handle.classList.remove('is-dragging');
            try {
                handle.releasePointerCapture(pointerId);
            } catch (err) {
                /* ignore */
            }
        }
        const ratio = captchaDragMaxCss > 0 ? captchaDragOffsetCss / captchaDragMaxCss : 0;
        if (!shouldSubmit || ratio < 0.02) {
            setCaptchaSlider(0);
            return;
        }
        submitCaptcha(ratio);
    }

    function handleCaptchaKeyDown(e) {
        if (!captcha || captchaLoading || captchaSubmitting) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const step = e.key === 'ArrowRight' ? 0.05 : -0.05;
            const current = captchaDragMaxCss > 0 ? captchaDragOffsetCss / captchaDragMaxCss : 0;
            setCaptchaSlider(current + step);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            submitCaptcha();
        }
    }

    async function submitCaptcha(ratioArg) {
        if (!captcha || captchaLoading || captchaSubmitting) return;
        const ratio = typeof ratioArg === 'number'
            ? ratioArg
            : (captchaDragMaxCss > 0 ? captchaDragOffsetCss / captchaDragMaxCss : 0);
        if (!pendingPhone || ratio <= 0) {
            if (ratio <= 0) setCaptchaSlider(0);
            return;
        }
        const offset = Math.round(ratio * captcha.maxOffset);
        if (offset <= 0) {
            setCaptchaSlider(0);
            return;
        }

        const requestPhone = pendingPhone;
        const requestCaptchaId = captcha.captchaId;
        setCaptchaError('');
        setCaptchaBusy(true);

        try {
            const response = await fetch(`${API_BASE}/api/auth/send-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: requestPhone,
                    captchaId: requestCaptchaId,
                    captchaOffset: offset
                })
            });
            const result = await response.json();
            if (result.success) {
                captchaSubmitting = false;
                closeCaptchaOverlay();
                showMessage('验证码已发送，请查收短信', 'success');
                startCountdown(60);
                return;
            }
            const message = result.message || '发送失败';
            const isCaptchaFailure = /滑块验证|验证失败/.test(message);
            const overlay = document.getElementById('authCaptchaOverlay');
            if (isCaptchaFailure && overlay && !overlay.hidden) {
                setCaptchaBusy(false);
                setCaptchaError(message);
                await loadCaptcha(true);
                return;
            }
            captchaSubmitting = false;
            closeCaptchaOverlay();
            showMessage(message, 'error');
        } catch (error) {
            console.error('Send code error:', error);
            captchaSubmitting = false;
            closeCaptchaOverlay();
            showMessage('网络错误，请检查后端服务', 'error');
        } finally {
            const overlay = document.getElementById('authCaptchaOverlay');
            if (overlay && !overlay.hidden) {
                setCaptchaBusy(false);
                const handle = document.getElementById('authCaptchaHandle');
                if (handle) handle.disabled = !captcha || captchaLoading;
            }
        }
    }

    function startCountdown(seconds) {
        const btn = document.getElementById('authSendCode');
        let left = seconds;

        btn.textContent = `${left}s 后重发`;
        btn.disabled = true;

        const timer = setInterval(() => {
            left--;
            if (left <= 0) {
                clearInterval(timer);
                btn.textContent = '获取验证码';
                btn.disabled = false;
            } else {
                btn.textContent = `${left}s 后重发`;
            }
        }, 1000);
    }

    async function handleLogin() {
        const account = document.getElementById('authPhone').value.trim();
        const secret = document.getElementById('authCode').value.trim();

        if (!account || !secret) {
            showMessage('请填写完整信息', 'error');
            return;
        }

        const isPhone = /^1[3-9]\d{9}$/.test(account);
        if (!isPhone && !/[^\d\s]/.test(account)) {
            showMessage('请输入有效的手机号', 'error');
            return;
        }

        if (isPhone && !/^\d{4,6}$/.test(secret)) {
            showMessage('请输入有效的验证码', 'error');
            return;
        }

        const loginBtn = document.getElementById('authLoginBtn');
        const endpoint = isPhone ? '/api/auth/login' : '/api/auth/developer-login';
        const payload = isPhone
            ? { phone: account, code: secret }
            : { account: account, password: secret };

        try {
            loginBtn.textContent = '登录中...';
            loginBtn.disabled = true;

            const response = await fetch(`${API_BASE}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (result.success) {
                // 登录成功
                saveUser({
                    phone: result.data.phone || account,
                    maskedPhone: result.data.maskedPhone || maskPhone(account),
                    token: result.data.token || '',
                    loginTime: result.data.loginTime,
                    expiresAt: result.data.expiresAt
                });
                closeModal();
                renderSidebarBtn();
                alert('登录成功！');

                // 触发登录成功事件
                window.dispatchEvent(new CustomEvent('cipher-login-success', { detail: getUser() }));

                // 清空表单
                document.getElementById('authPhone').value = '';
                document.getElementById('authCode').value = '';
                syncSecretInputMode();
            } else {
                showMessage(result.message || '登录失败', 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            showMessage('网络错误，请检查后端服务', 'error');
        } finally {
            loginBtn.textContent = '登 录';
            loginBtn.disabled = false;
        }
    }

    function syncSecretInputMode() {
        const accountInput = document.getElementById('authPhone');
        const secretInput = document.getElementById('authCode');
        if (!accountInput || !secretInput) return;

        const account = accountInput.value.trim();
        const phoneMode = !account || /^\d+$/.test(account);

        secretInput.maxLength = phoneMode ? 6 : 64;
        secretInput.setAttribute('inputmode', phoneMode ? 'numeric' : 'text');
        secretInput.setAttribute('autocomplete', phoneMode ? 'one-time-code' : 'current-password');
        secretInput.placeholder = phoneMode ? '验证码' : '密码';
    }

    function handleLogout() {
        if (confirm('确定要退出登录吗？')) {
            localStorage.removeItem(STORAGE_KEY);
            renderSidebarBtn();
            // 触发登出事件
            window.dispatchEvent(new CustomEvent('cipher-logout-success'));
        }
    }

    // === 状态管理 ===
    function saveUser(user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    }

    function getUser() {
        const data = localStorage.getItem(STORAGE_KEY);
        if (!data) return null;
        try {
            const user = JSON.parse(data);
            if (!user || !user.token) return null;
            return user;
        } catch (error) {
            localStorage.removeItem(STORAGE_KEY);
            return null;
        }
    }

    function getAuthHeaders() {
        const user = getUser();
        return user && user.token ? { Authorization: `Bearer ${user.token}` } : {};
    }

    function showMessage(msg, type = 'error') {
        const el = document.getElementById('authMessage');
        if (el) {
            el.textContent = msg;
            el.className = `auth-message ${type}`;
        }
    }

    // === 公开接口 ===
    window.CipherAuth = {
        getUser: getUser,
        getAuthHeaders: getAuthHeaders,
        openModal: openModal
    };

    // 启动
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
