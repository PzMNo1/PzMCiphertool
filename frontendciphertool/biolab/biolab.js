/**
 * 生物实验室模块
 * - DNA 工坊：序列清洗、GC / Tm / 分子量、转录、翻译、反向互补、ORF
 * - 蛋白质分析：分子量、近似等电点、GRAVY、氨基酸组成、疏水性曲线
 * - 遗传学计算：单 / 双基因 Punnett 方格、Hardy-Weinberg 平衡
 * - 密码子表：标准遗传密码查询与复制
 *
 * 计算逻辑在 biolab-core.js（window.BioLabCore），本文件只负责渲染与交互。
 */
(function () {
    'use strict';

    const CORE = window.BioLabCore;
    if (!CORE) {
        console.error('[biolab] BioLabCore 未加载，生物实验室无法初始化');
        return;
    }

    const PANELS = ['dna', 'protein', 'genetics', 'codons'];
    const MAX_ANALYSIS_CHARS = 20000;
    const DEMO_DNA = 'ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG';
    const DEMO_PROTEIN = 'MKWVTFISLLFLFSSAYSRGVFRR';
    const DEMO_HW = { AA: 25, Aa: 50, aa: 25 };
    const PLACEHOLDER_HELIX = 'ATGCGTACGTAGCTAGCGATCGATCGTAGCTAGCTAGC';
    const BASE_COLORS = { A: '#3dffa0', T: '#ff6b8a', U: '#ff6b8a', G: '#40e0ff', C: '#f5c542' };
    const AA_ORDER = 'ACDEFGHIKLMNPQRSTVWY'.split('');
    const TONE_CLASSES = ['tone-0', 'tone-1', 'tone-2', 'tone-3'];

    let initialized = false;
    let currentPanel = 'dna';
    let dnaResult = null;
    let proteinResult = null;
    let helixRaf = 0;
    let helixSequence = '';
    let toastTimer = 0;
    let resizeBound = false;

    const $ = id => document.getElementById(id);

    function escapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch]));
    }

    function debounce(fn, wait) {
        let timer = 0;
        return function () {
            const args = arguments;
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(null, args), wait);
        };
    }

    function setText(id, value) {
        const node = $(id);
        if (node) node.textContent = value;
    }

    function showToast(message) {
        const toast = $('biolab-toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), 1700);
    }

    function copyText(text, label) {
        if (!text) {
            showToast('暂无可复制的内容');
            return;
        }
        const done = () => showToast((label || '内容') + '已复制');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
        } else {
            fallbackCopy(text, done);
        }
    }

    function fallbackCopy(text, done) {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try {
            document.execCommand('copy');
            done();
        } catch (error) {
            showToast('当前浏览器不允许自动复制');
        }
        area.remove();
    }

    function formatSequence(sequence, width) {
        if (!sequence) return '';
        const size = width || 60;
        const chunks = [];
        for (let i = 0; i < sequence.length; i += size) chunks.push(sequence.slice(i, i + size));
        return chunks.join('\n');
    }

    function formatPercent(probability) {
        const pct = probability * 100;
        if (!Number.isFinite(pct)) return '—';
        return pct.toFixed(2).replace(/\.?0+$/, '') + '%';
    }

    function formatMass(mass) {
        if (!mass) return '—';
        if (mass >= 1000) return (mass / 1000).toFixed(2) + ' kDa';
        return mass.toFixed(1) + ' Da';
    }

    function moduleVisible() {
        const container = $('biolab-container');
        return !!container && getComputedStyle(container).display !== 'none';
    }

    /* ------------------------------------------------------------------ */
    /* 模板                                                                */
    /* ------------------------------------------------------------------ */

    function template() {
        return `
<section class="biolab-shell" aria-label="生物实验室">
    <header class="biolab-hero">
        <p class="biolab-kicker">PZM BIO COMPUTATIONAL LAB</p>
        <h2 class="neon-title biolab-title" data-text="BIOLOGY LABORATORY">BIOLOGY LABORATORY</h2>
        <p class="biolab-subtitle">生物实验室 · 从一个序列开始，读懂 DNA、蛋白质与遗传规律</p>
        <nav class="biolab-tabs" id="biolab-tabs" role="tablist" aria-label="生物实验室子模块">
            <button type="button" class="biolab-tab active" role="tab" id="biolab-tab-dna" data-panel="dna" aria-selected="true" aria-controls="biolab-panel-dna" tabindex="0">
                <span class="biolab-tab-index">01</span>
                <span class="biolab-tab-copy"><strong>DNA 工坊</strong><em>DNA WORKBENCH</em></span>
            </button>
            <button type="button" class="biolab-tab" role="tab" id="biolab-tab-protein" data-panel="protein" aria-selected="false" aria-controls="biolab-panel-protein" tabindex="-1">
                <span class="biolab-tab-index">02</span>
                <span class="biolab-tab-copy"><strong>蛋白质分析</strong><em>PROTEIN</em></span>
            </button>
            <button type="button" class="biolab-tab" role="tab" id="biolab-tab-genetics" data-panel="genetics" aria-selected="false" aria-controls="biolab-panel-genetics" tabindex="-1">
                <span class="biolab-tab-index">03</span>
                <span class="biolab-tab-copy"><strong>遗传学计算</strong><em>GENETICS</em></span>
            </button>
            <button type="button" class="biolab-tab" role="tab" id="biolab-tab-codons" data-panel="codons" aria-selected="false" aria-controls="biolab-panel-codons" tabindex="-1">
                <span class="biolab-tab-index">04</span>
                <span class="biolab-tab-copy"><strong>密码子表</strong><em>CODON TABLE</em></span>
            </button>
        </nav>
    </header>

    <div class="biolab-panels">
        <section class="biolab-panel active" id="biolab-panel-dna" data-panel="dna" role="tabpanel" aria-labelledby="biolab-tab-dna">
            <div class="biolab-dna-grid">
                <article class="biolab-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">SEQUENCE WORKBENCH</p>
                            <h3>DNA / RNA 序列</h3>
                        </div>
                        <span class="biolab-badge">LIVE</span>
                    </div>
                    <label class="biolab-field" for="biolab-dna-input">
                        <span class="biolab-field-label">粘贴序列或 FASTA（支持 A / T / G / C / U）</span>
                        <textarea id="biolab-dna-input" class="biolab-textarea" rows="6" spellcheck="false" placeholder="ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG"></textarea>
                    </label>
                    <div class="biolab-actions">
                        <button type="button" class="biolab-btn biolab-btn-primary" data-dna-action="demo">示例序列</button>
                        <button type="button" class="biolab-btn" data-dna-action="revcomp">反向互补</button>
                        <button type="button" class="biolab-btn" data-dna-action="transcribe">转录 mRNA</button>
                        <button type="button" class="biolab-btn" data-dna-action="translate">翻译 → 蛋白质</button>
                        <button type="button" class="biolab-btn biolab-btn-ghost" data-dna-action="clear">清空</button>
                    </div>
                    <p class="biolab-note" id="biolab-dna-note" role="status">等待输入序列。</p>
                    <div class="biolab-stats">
                        <div class="biolab-stat"><span>长度</span><strong id="biolab-stat-length">—</strong></div>
                        <div class="biolab-stat"><span>GC 含量</span><strong id="biolab-stat-gc">—</strong></div>
                        <div class="biolab-stat"><span>解链温度</span><strong id="biolab-stat-tm">—</strong></div>
                        <div class="biolab-stat"><span>单链分子量</span><strong id="biolab-stat-mass">—</strong></div>
                        <div class="biolab-stat"><span>序列类型</span><strong id="biolab-stat-type">—</strong></div>
                    </div>
                    <div class="biolab-composition" id="biolab-dna-composition" aria-label="碱基组成"></div>
                    <p class="biolab-note biolab-note-dim">Tm 为近似估算；分子量按单链核酸计算。</p>
                </article>

                <aside class="biolab-card biolab-helix-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">STRUCTURE VIEW</p>
                            <h3>DNA 双螺旋</h3>
                        </div>
                        <span class="biolab-badge biolab-badge-dim">5' → 3'</span>
                    </div>
                    <div class="biolab-helix-stage">
                        <canvas id="biolab-helix-canvas" aria-label="DNA 双螺旋结构示意"></canvas>
                        <div class="biolab-helix-empty" id="biolab-helix-empty">输入序列后生成结构示意</div>
                    </div>
                    <div class="biolab-helix-legend">
                        <span><i style="background:#3dffa0"></i>A</span>
                        <span><i style="background:#ff6b8a"></i>T / U</span>
                        <span><i style="background:#40e0ff"></i>G</span>
                        <span><i style="background:#f5c542"></i>C</span>
                    </div>
                </aside>
            </div>

            <div class="biolab-results">
                <article class="biolab-card biolab-output">
                    <div class="biolab-output-head">
                        <h4>mRNA 转录</h4>
                        <button type="button" class="biolab-mini-btn" data-copy="rna">复制</button>
                    </div>
                    <pre class="biolab-code" id="biolab-out-rna">—</pre>
                </article>
                <article class="biolab-card biolab-output">
                    <div class="biolab-output-head">
                        <h4>蛋白质翻译</h4>
                        <button type="button" class="biolab-mini-btn" data-copy="protein">复制</button>
                    </div>
                    <pre class="biolab-code" id="biolab-out-protein">—</pre>
                </article>
                <article class="biolab-card biolab-output">
                    <div class="biolab-output-head">
                        <h4>反向互补</h4>
                        <button type="button" class="biolab-mini-btn" data-copy="revcomp">复制</button>
                    </div>
                    <pre class="biolab-code" id="biolab-out-revcomp">—</pre>
                </article>
                <article class="biolab-card biolab-output biolab-output-wide">
                    <div class="biolab-output-head">
                        <h4>开放阅读框 ORF</h4>
                        <span class="biolab-hint">≥ 6 aa · 双链六框</span>
                    </div>
                    <div class="biolab-orfs" id="biolab-out-orfs"><p class="biolab-empty">—</p></div>
                </article>
            </div>
        </section>

        <section class="biolab-panel" id="biolab-panel-protein" data-panel="protein" role="tabpanel" aria-labelledby="biolab-tab-protein" hidden>
            <div class="biolab-protein-grid">
                <article class="biolab-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">PROTEIN SEQUENCE</p>
                            <h3>蛋白质 / 多肽序列</h3>
                        </div>
                        <span class="biolab-badge">AMINO ACIDS</span>
                    </div>
                    <label class="biolab-field" for="biolab-protein-input">
                        <span class="biolab-field-label">粘贴单字母氨基酸序列（20 种标准氨基酸，兼容 B / Z / X / U / O）</span>
                        <textarea id="biolab-protein-input" class="biolab-textarea" rows="6" spellcheck="false" placeholder="MKWVTFISLLFLFSSAYSRGVFRR"></textarea>
                    </label>
                    <div class="biolab-actions">
                        <button type="button" class="biolab-btn biolab-btn-primary" data-protein-action="demo">示例蛋白</button>
                        <button type="button" class="biolab-btn biolab-btn-ghost" data-protein-action="clear">清空</button>
                    </div>
                    <p class="biolab-note" id="biolab-protein-note" role="status">等待输入蛋白质序列。</p>
                    <div class="biolab-stats">
                        <div class="biolab-stat"><span>长度</span><strong id="biolab-protein-length">—</strong></div>
                        <div class="biolab-stat"><span>分子量</span><strong id="biolab-protein-mass">—</strong></div>
                        <div class="biolab-stat"><span>近似 pI</span><strong id="biolab-protein-pi">—</strong></div>
                        <div class="biolab-stat"><span>GRAVY</span><strong id="biolab-protein-gravy">—</strong></div>
                        <div class="biolab-stat"><span>芳香性</span><strong id="biolab-protein-aromaticity">—</strong></div>
                    </div>
                </article>

                <article class="biolab-card biolab-chart-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">HYDROPATHY</p>
                            <h3>疏水性曲线</h3>
                        </div>
                        <span class="biolab-badge biolab-badge-dim">KYTE–DOOLITTLE</span>
                    </div>
                    <div class="biolab-chart-stage">
                        <canvas id="biolab-hydropathy-canvas" aria-label="蛋白质疏水性曲线"></canvas>
                        <div class="biolab-chart-empty" id="biolab-hydropathy-empty">输入蛋白质序列后绘制曲线</div>
                    </div>
                    <p class="biolab-note biolab-note-dim">窗口 9 残基滑动平均；0 以上偏疏水，0 以下偏亲水。</p>
                </article>
            </div>

            <article class="biolab-card biolab-composition-card">
                <div class="biolab-card-head">
                    <div>
                        <p class="biolab-card-kicker">AMINO ACID COMPOSITION</p>
                        <h3>氨基酸组成</h3>
                    </div>
                    <span class="biolab-hint">20 种标准氨基酸</span>
                </div>
                <div class="biolab-aa-grid" id="biolab-protein-composition"></div>
            </article>
        </section>

        <section class="biolab-panel" id="biolab-panel-genetics" data-panel="genetics" role="tabpanel" aria-labelledby="biolab-tab-genetics" hidden>
            <div class="biolab-genetics-grid">
                <article class="biolab-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">MENDELIAN CROSS</p>
                            <h3>孟德尔杂交</h3>
                        </div>
                        <span class="biolab-badge">PUNNETT</span>
                    </div>
                    <div class="biolab-parent-row">
                        <label class="biolab-parent" for="biolab-parent-a">
                            <span>亲本 A</span>
                            <input id="biolab-parent-a" type="text" autocomplete="off" spellcheck="false" placeholder="Aa">
                        </label>
                        <span class="biolab-cross" aria-hidden="true">×</span>
                        <label class="biolab-parent" for="biolab-parent-b">
                            <span>亲本 B</span>
                            <input id="biolab-parent-b" type="text" autocomplete="off" spellcheck="false" placeholder="Aa">
                        </label>
                    </div>
                    <div class="biolab-actions">
                        <button type="button" class="biolab-btn biolab-btn-primary" data-genetics-action="demo-mono">Aa × Aa</button>
                        <button type="button" class="biolab-btn" data-genetics-action="demo-di">AaBb × AaBb</button>
                        <button type="button" class="biolab-btn" data-genetics-action="swap">交换亲本</button>
                        <button type="button" class="biolab-btn biolab-btn-ghost" data-genetics-action="clear">清空</button>
                    </div>
                    <p class="biolab-note" id="biolab-genetics-note" role="status">输入单基因（Aa）或双基因（AaBb）基因型。</p>
                    <p class="biolab-note biolab-note-dim">大写字母代表显性等位基因；<code>A_</code> 表示至少一个显性等位基因。</p>
                </article>

                <article class="biolab-card biolab-punnett-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">PUNNETT SQUARE</p>
                            <h3>子代方格</h3>
                        </div>
                        <span class="biolab-badge biolab-badge-dim">GAMETES</span>
                    </div>
                    <div class="biolab-punnett-scroll">
                        <table class="biolab-punnett" id="biolab-punnett"></table>
                    </div>
                </article>
            </div>

            <div class="biolab-genetics-grid">
                <article class="biolab-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">GENOTYPE RATIO</p>
                            <h3>基因型比例</h3>
                        </div>
                    </div>
                    <div class="biolab-ratios" id="biolab-genotype-ratios"><p class="biolab-empty">—</p></div>
                </article>
                <article class="biolab-card">
                    <div class="biolab-card-head">
                        <div>
                            <p class="biolab-card-kicker">PHENOTYPE RATIO</p>
                            <h3>表型比例</h3>
                        </div>
                    </div>
                    <div class="biolab-ratios" id="biolab-phenotype-ratios"><p class="biolab-empty">—</p></div>
                </article>
            </div>

            <article class="biolab-card">
                <div class="biolab-card-head">
                    <div>
                        <p class="biolab-card-kicker">HARDY–WEINBERG</p>
                        <h3>群体遗传平衡</h3>
                    </div>
                    <span class="biolab-badge biolab-badge-dim">p² + 2pq + q²</span>
                </div>
                <div class="biolab-hw-grid">
                    <label class="biolab-hw-field" for="biolab-hw-AA">
                        <span>AA 个体数</span>
                        <input id="biolab-hw-AA" type="number" min="0" step="1" inputmode="numeric" value="25">
                    </label>
                    <label class="biolab-hw-field" for="biolab-hw-Aa">
                        <span>Aa 个体数</span>
                        <input id="biolab-hw-Aa" type="number" min="0" step="1" inputmode="numeric" value="50">
                    </label>
                    <label class="biolab-hw-field" for="biolab-hw-aa">
                        <span>aa 个体数</span>
                        <input id="biolab-hw-aa" type="number" min="0" step="1" inputmode="numeric" value="25">
                    </label>
                    <button type="button" class="biolab-btn biolab-btn-primary" id="biolab-hw-demo">示例</button>
                </div>
                <div class="biolab-hw-result" id="biolab-hw-result"></div>
                <p class="biolab-note biolab-note-dim">根据输入群体估算等位基因频率 p、q，以及平衡状态下的基因型频率。</p>
            </article>
        </section>

        <section class="biolab-panel" id="biolab-panel-codons" data-panel="codons" role="tabpanel" aria-labelledby="biolab-tab-codons" hidden>
            <article class="biolab-card biolab-codon-card">
                <div class="biolab-card-head biolab-codon-head">
                    <div>
                        <p class="biolab-card-kicker">STANDARD GENETIC CODE</p>
                        <h3>标准遗传密码</h3>
                    </div>
                    <div class="biolab-codon-tools">
                        <input id="biolab-codon-search" type="search" autocomplete="off" spellcheck="false" placeholder="搜索密码子 / 氨基酸...">
                        <span class="biolab-codon-count" id="biolab-codon-count">64 / 64</span>
                    </div>
                </div>
                <div class="biolab-codon-legend" aria-label="氨基酸性质图例">
                    <span class="group-hydrophobic">疏水</span>
                    <span class="group-polar">极性</span>
                    <span class="group-positive">正电</span>
                    <span class="group-negative">负电</span>
                    <span class="group-special">特殊</span>
                    <span class="group-stop">终止</span>
                </div>
                <div class="biolab-codon-grid" id="biolab-codon-grid"></div>
                <p class="biolab-note biolab-note-dim">点击任意密码子复制；ATG 为起始密码子，TAA / TAG / TGA 为终止密码子。</p>
            </article>
        </section>
    </div>

    <footer class="biolab-foot">
        <span class="biolab-foot-dot" aria-hidden="true"></span>
        所有计算在浏览器本地完成，序列不会上传服务器
        <span class="biolab-foot-sep" aria-hidden="true">/</span>
        MVP：DNA · 蛋白质 · 遗传学 · 密码子表
    </footer>
</section>
<div class="biolab-toast" id="biolab-toast" role="status" aria-live="polite"></div>`;
    }

    /* ------------------------------------------------------------------ */
    /* 渲染                                                                */
    /* ------------------------------------------------------------------ */

    function renderDNA() {
        const input = $('biolab-dna-input');
        if (!input) return;
        const raw = input.value;
        let text = raw;
        let truncated = false;
        if (text.length > MAX_ANALYSIS_CHARS) {
            text = text.slice(0, MAX_ANALYSIS_CHARS);
            truncated = true;
        }
        const result = CORE.analyzeDNA(text);
        dnaResult = result;
        helixSequence = result.sequence;

        const notes = [];
        if (!result.length) {
            notes.push('等待输入序列。支持 DNA / RNA、FASTA 和换行。');
            if (result.invalid.length) notes.push(`已忽略无效字符：${result.invalid.join(' ')}`);
            if (truncated) notes.push(`序列超过 ${MAX_ANALYSIS_CHARS} 字符，仅分析前 ${MAX_ANALYSIS_CHARS} 字符。`);
        } else {
            if (result.type === 'rna') notes.push('检测到 RNA（U），按 RNA 处理。');
            if (result.type === 'mixed') notes.push('同时检测到 T 和 U，统一按 DNA 处理。');
            if (result.headers.length) notes.push(`已读取 FASTA 标题：${result.headers[0]}`);
            if (result.invalid.length) notes.push(`已忽略无效字符：${result.invalid.join(' ')}`);
            if (truncated) notes.push(`序列超过 ${MAX_ANALYSIS_CHARS} 字符，仅分析前 ${MAX_ANALYSIS_CHARS} 字符。`);
            if (!notes.length) notes.push('序列有效，统计与翻译结果实时更新。');
        }
        const note = $('biolab-dna-note');
        if (note) {
            note.textContent = notes.join(' ');
            note.classList.toggle('biolab-note-warn', result.invalid.length > 0 || truncated);
        }

        setText('biolab-stat-length', result.length ? `${result.length} nt` : '—');
        setText('biolab-stat-gc', result.length ? `${result.gc.toFixed(1)}%` : '—');
        setText('biolab-stat-tm', result.length && result.tm != null ? `${result.tm.toFixed(1)} °C` : '—');
        setText('biolab-stat-mass', result.length ? formatMass(result.mass) : '—');
        setText('biolab-stat-type', result.length
            ? (result.type === 'rna' ? 'RNA' : result.type === 'mixed' ? 'DNA / RNA 混合' : 'DNA')
            : '—');

        renderDNAComposition(result);
        setText('biolab-out-rna', result.length ? formatSequence(result.rna) : '—');
        setText('biolab-out-protein', result.length ? formatSequence(result.protein) : '—');
        setText('biolab-out-revcomp', result.length ? formatSequence(result.reverseComplement) : '—');
        renderORFs(result.orfs);

        const empty = $('biolab-helix-empty');
        if (empty) empty.style.display = result.length ? 'none' : 'grid';
        if (currentPanel === 'dna') {
            drawHelix(performance.now());
            startHelix();
        }
    }

    function renderDNAComposition(result) {
        const host = $('biolab-dna-composition');
        if (!host) return;
        if (!result.length) {
            host.innerHTML = '<p class="biolab-empty">输入序列后显示 A / T / G / C 组成。</p>';
            return;
        }
        const isRna = result.type === 'rna';
        const rows = isRna
            ? [['A', result.counts.A, BASE_COLORS.A], ['U', result.counts.T, BASE_COLORS.U], ['G', result.counts.G, BASE_COLORS.G], ['C', result.counts.C, BASE_COLORS.C]]
            : [['A', result.counts.A, BASE_COLORS.A], ['T', result.counts.T, BASE_COLORS.T], ['G', result.counts.G, BASE_COLORS.G], ['C', result.counts.C, BASE_COLORS.C]];
        const total = result.length;
        const bar = rows.map(([, count, color]) => count
            ? `<span style="width:${(count / total) * 100}%;background:${color}"></span>`
            : '').join('');
        const legend = rows.map(([base, count, color]) => `
            <span><i style="background:${color}"></i>${base} <b>${count}</b><em>${((count / total) * 100).toFixed(1)}%</em></span>`).join('');
        host.innerHTML = `<div class="biolab-comp-bar">${bar}</div><div class="biolab-comp-legend">${legend}</div>`;
    }

    function renderORFs(orfs) {
        const host = $('biolab-out-orfs');
        if (!host) return;
        if (!orfs.length) {
            host.innerHTML = '<p class="biolab-empty">未找到 ≥ 6 aa 的开放阅读框。</p>';
            return;
        }
        const shown = orfs.slice(0, 12);
        const rows = shown.map(orf => `
            <div class="biolab-orf">
                <span class="biolab-orf-frame">${orf.frame > 0 ? '+' : ''}${orf.frame}</span>
                <span class="biolab-orf-range">${orf.start + 1}–${orf.end} nt</span>
                <span class="biolab-orf-len">${orf.aaLength} aa</span>
                <code title="${escapeHtml(orf.protein)}">${escapeHtml(orf.protein)}</code>
            </div>`).join('');
        const more = orfs.length > shown.length
            ? `<p class="biolab-empty">还有 ${orfs.length - shown.length} 个 ORF 未显示（按长度排序）。</p>`
            : '';
        host.innerHTML = `<div class="biolab-orf-list">${rows}</div>${more}`;
    }

    function renderProtein() {
        const input = $('biolab-protein-input');
        if (!input) return;
        const raw = input.value;
        let text = raw;
        let truncated = false;
        if (text.length > MAX_ANALYSIS_CHARS) {
            text = text.slice(0, MAX_ANALYSIS_CHARS);
            truncated = true;
        }
        const result = CORE.analyzeProtein(text);
        proteinResult = result;

        const notes = [];
        if (!result.length) {
            notes.push('等待输入蛋白质序列。');
            if (result.invalid.length) notes.push(`已忽略无效字符：${result.invalid.join(' ')}`);
            if (truncated) notes.push(`序列超过 ${MAX_ANALYSIS_CHARS} 字符，仅分析前 ${MAX_ANALYSIS_CHARS} 字符。`);
        } else {
            if (result.headers.length) notes.push(`已读取 FASTA 标题：${result.headers[0]}`);
            if (result.invalid.length) notes.push(`已忽略无效字符：${result.invalid.join(' ')}`);
            if (truncated) notes.push(`序列超过 ${MAX_ANALYSIS_CHARS} 字符，仅分析前 ${MAX_ANALYSIS_CHARS} 字符。`);
            if (!notes.length) notes.push('氨基酸组成、分子量与疏水性曲线实时更新。');
        }
        const note = $('biolab-protein-note');
        if (note) {
            note.textContent = notes.join(' ');
            note.classList.toggle('biolab-note-warn', result.invalid.length > 0 || truncated);
        }

        setText('biolab-protein-length', result.length ? `${result.length} aa` : '—');
        setText('biolab-protein-mass', result.length ? formatMass(result.mass) : '—');
        setText('biolab-protein-pi', result.length && result.pI != null ? result.pI.toFixed(2) : '—');
        setText('biolab-protein-gravy', result.length && result.gravy != null ? result.gravy.toFixed(3) : '—');
        setText('biolab-protein-aromaticity', result.length ? `${(result.aromaticity * 100).toFixed(1)}%` : '—');

        renderProteinComposition(result);
        drawHydropathy(result.hydropathy);
    }

    function renderProteinComposition(result) {
        const host = $('biolab-protein-composition');
        if (!host) return;
        if (!result.length) {
            host.innerHTML = '<p class="biolab-empty">输入序列后显示 20 种标准氨基酸的组成。</p>';
            return;
        }
        const max = Math.max(1, ...AA_ORDER.map(aa => result.counts[aa]));
        host.innerHTML = AA_ORDER.map(aa => {
            const count = result.counts[aa];
            const info = CORE.AA_INFO[aa];
            return `<div class="biolab-aa-row${count ? '' : ' is-zero'}">
                <span class="biolab-aa-label"><b>${aa}</b><em>${info.three}</em></span>
                <span class="biolab-aa-track"><span style="width:${(count / max) * 100}%"></span></span>
                <span class="biolab-aa-count">${count}</span>
            </div>`;
        }).join('');
    }

    function renderGenetics() {
        const a = $('biolab-parent-a');
        const b = $('biolab-parent-b');
        if (!a || !b) return;
        const result = CORE.punnett(a.value, b.value);
        const note = $('biolab-genetics-note');
        const table = $('biolab-punnett');
        const genotypeHost = $('biolab-genotype-ratios');
        const phenotypeHost = $('biolab-phenotype-ratios');
        if (result.error) {
            if (note) {
                note.textContent = result.error;
                note.classList.add('biolab-note-warn');
            }
            if (table) table.innerHTML = '<tbody><tr><td class="biolab-punnett-empty">输入有效的亲本基因型后显示方格。</td></tr></tbody>';
            if (genotypeHost) genotypeHost.innerHTML = '<p class="biolab-empty">—</p>';
            if (phenotypeHost) phenotypeHost.innerHTML = '<p class="biolab-empty">—</p>';
            return;
        }
        if (note) {
            note.textContent = `共 ${result.cells.length} 个等位基因组合；亲本 A：${result.parents[0]}，亲本 B：${result.parents[1]}。`;
            note.classList.remove('biolab-note-warn');
        }
        renderPunnett(result, table);
        renderRatios(result.genotypes, genotypeHost);
        renderRatios(result.phenotypes, phenotypeHost);
    }

    function renderPunnett(result, table) {
        if (!table) return;
        const head = `<thead><tr><th class="biolab-punnett-corner">A \\ B</th>${
            result.gametesB.map(g => `<th>${escapeHtml(g.label)}</th>`).join('')
        }</tr></thead>`;
        const body = result.gametesA.map(gameteA => {
            const cells = result.gametesB.map(gameteB => {
                const cell = result.cells.find(item => item.row === gameteA.label && item.col === gameteB.label);
                if (!cell) return '<td></td>';
                const tone = TONE_CLASSES[Math.max(0, result.phenotypes.findIndex(p => p.label === cell.phenotype)) % TONE_CLASSES.length];
                return `<td class="${tone}">
                    <span class="biolab-pgenotype">${escapeHtml(cell.genotype)}</span>
                    <span class="biolab-pphenotype">${escapeHtml(cell.phenotype)}</span>
                    <span class="biolab-pprob">${formatPercent(cell.prob)}</span>
                </td>`;
            }).join('');
            return `<tr><th>${escapeHtml(gameteA.label)}</th>${cells}</tr>`;
        }).join('');
        table.innerHTML = `${head}<tbody>${body}</tbody>`;
    }

    function renderRatios(groups, host) {
        if (!host) return;
        if (!groups.length) {
            host.innerHTML = '<p class="biolab-empty">—</p>';
            return;
        }
        const max = Math.max(...groups.map(group => group.prob), 1e-9);
        host.innerHTML = groups.map(group => `
            <div class="biolab-ratio">
                <span class="biolab-ratio-label">${escapeHtml(group.label)}</span>
                <span class="biolab-ratio-track"><span style="width:${(group.prob / max) * 100}%"></span></span>
                <span class="biolab-ratio-value">${formatPercent(group.prob)}</span>
            </div>`).join('');
    }

    function renderHardyWeinberg() {
        const AA = Number($('biolab-hw-AA') && $('biolab-hw-AA').value);
        const Aa = Number($('biolab-hw-Aa') && $('biolab-hw-Aa').value);
        const aa = Number($('biolab-hw-aa') && $('biolab-hw-aa').value);
        const result = CORE.hardyWeinberg({ AA, Aa, aa });
        const host = $('biolab-hw-result');
        if (!host) return;
        if (result.error) {
            host.innerHTML = `<p class="biolab-empty">${escapeHtml(result.error)}</p>`;
            return;
        }
        host.innerHTML = `
            <div class="biolab-hw-metrics">
                <div><span>p（A 频率）</span><strong>${result.p.toFixed(4)}</strong></div>
                <div><span>q（a 频率）</span><strong>${result.q.toFixed(4)}</strong></div>
                <div><span>样本量</span><strong>${result.total}</strong></div>
            </div>
            <div class="biolab-hw-freqs">
                <div><span>AA</span><strong>${(result.expected.AA * 100).toFixed(1)}%</strong><em>预期 ${result.expectedCounts.AA.toFixed(1)} 人</em></div>
                <div><span>Aa</span><strong>${(result.expected.Aa * 100).toFixed(1)}%</strong><em>预期 ${result.expectedCounts.Aa.toFixed(1)} 人</em></div>
                <div><span>aa</span><strong>${(result.expected.aa * 100).toFixed(1)}%</strong><em>预期 ${result.expectedCounts.aa.toFixed(1)} 人</em></div>
            </div>`;
    }

    function renderCodonTable() {
        const grid = $('biolab-codon-grid');
        if (!grid) return;
        const search = $('biolab-codon-search');
        const query = (search ? search.value : '').trim().toLowerCase();
        const all = CORE.getCodonTable();
        const filtered = query
            ? all.filter(item => [item.codon, item.aa, item.three, item.name, item.groupLabel]
                .some(value => String(value).toLowerCase().includes(query)))
            : all;
        const count = $('biolab-codon-count');
        if (count) count.textContent = `${filtered.length} / ${all.length}`;
        if (!filtered.length) {
            grid.innerHTML = '<p class="biolab-empty biolab-codon-empty">没有匹配的密码子。</p>';
            return;
        }
        grid.innerHTML = filtered.map(item => {
            const badges = [
                item.isStart ? '<span class="biolab-codon-badge start">起始</span>' : '',
                item.isStop ? '<span class="biolab-codon-badge stop">终止</span>' : ''
            ].join('');
            return `<button type="button" class="biolab-codon group-${item.group}" data-codon="${item.codon}" title="${item.codon} → ${item.name}（${item.three}）">
                <span class="biolab-codon-seq">${item.codon}</span>
                <span class="biolab-codon-aa">${item.aa} <em>${item.three}</em></span>
                <span class="biolab-codon-name">${item.name}</span>
                ${badges}
            </button>`;
        }).join('');
    }

    /* ------------------------------------------------------------------ */
    /* Canvas                                                              */
    /* ------------------------------------------------------------------ */

    function prepareCanvas(canvas) {
        if (!canvas) return null;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return null;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bufferWidth = Math.round(width * dpr);
        const bufferHeight = Math.round(height * dpr);
        if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
            canvas.width = bufferWidth;
            canvas.height = bufferHeight;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx, width, height, dpr };
    }

    function drawHelix(time) {
        const canvas = $('biolab-helix-canvas');
        const prepared = prepareCanvas(canvas);
        if (!prepared) return;
        const { ctx, width, height } = prepared;
        ctx.clearRect(0, 0, width, height);

        const sequence = (helixSequence || PLACEHOLDER_HELIX).toUpperCase().replace(/[^ACGTU]/g, '') || PLACEHOLDER_HELIX;
        const isPlaceholder = !helixSequence;
        const amp = Math.max(24, Math.min(64, width * 0.19));
        const centerX = width / 2;
        const top = 22;
        const bottom = Math.max(top + 40, height - 22);
        const phase = time * 0.0011;

        // 背景纵向光带
        const glow = ctx.createLinearGradient(0, top, 0, bottom);
        glow.addColorStop(0, 'rgba(64,224,255,0)');
        glow.addColorStop(0.5, 'rgba(64,224,255,0.055)');
        glow.addColorStop(1, 'rgba(61,255,160,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(centerX - amp - 18, top, (amp + 18) * 2, bottom - top);

        ctx.save();
        if (isPlaceholder) ctx.globalAlpha = 0.35;

        // 两条主链
        [0, Math.PI].forEach((offset, index) => {
            const stroke = ctx.createLinearGradient(centerX - amp, 0, centerX + amp, 0);
            stroke.addColorStop(0, index === 0 ? '#40e0ff' : '#3dffa0');
            stroke.addColorStop(1, index === 0 ? '#2e9dff' : '#26c98a');
            ctx.beginPath();
            for (let y = top; y <= bottom; y += 2) {
                const angle = (y - top) * 0.028 + phase + offset;
                const x = centerX + Math.sin(angle) * amp;
                if (y === top) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 2.1;
            ctx.shadowColor = index === 0 ? 'rgba(64,224,255,0.75)' : 'rgba(61,255,160,0.75)';
            ctx.shadowBlur = 9;
            ctx.stroke();
            ctx.shadowBlur = 0;
        });

        // 碱基对横档
        let index = 0;
        for (let y = top; y <= bottom; y += 13) {
            const angle = (y - top) * 0.028 + phase;
            const x1 = centerX + Math.sin(angle) * amp;
            const x2 = centerX + Math.sin(angle + Math.PI) * amp;
            const base = sequence[index % sequence.length];
            const color = BASE_COLORS[base] || '#9db8c9';
            index += 1;

            ctx.strokeStyle = color + 'a8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x1, y);
            ctx.lineTo(x2, y);
            ctx.stroke();

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x1, y, 2.4, 0, Math.PI * 2);
            ctx.arc(x2, y, 2.4, 0, Math.PI * 2);
            ctx.fill();
        }

        // 扫描线
        const scanY = top + ((time * 0.045) % Math.max(1, bottom - top));
        const scan = ctx.createLinearGradient(0, scanY - 16, 0, scanY + 16);
        scan.addColorStop(0, 'rgba(61,255,160,0)');
        scan.addColorStop(0.5, 'rgba(61,255,160,0.32)');
        scan.addColorStop(1, 'rgba(61,255,160,0)');
        ctx.fillStyle = scan;
        ctx.fillRect(centerX - amp - 22, scanY - 16, (amp + 22) * 2, 32);
        ctx.restore();
    }

    function startHelix() {
        if (!moduleVisible() || currentPanel !== 'dna' || document.hidden) return;
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) {
            drawHelix(0);
            return;
        }
        if (helixRaf) return;
        const loop = time => {
            drawHelix(time);
            helixRaf = requestAnimationFrame(loop);
        };
        helixRaf = requestAnimationFrame(loop);
    }

    function stopHelix() {
        if (helixRaf) cancelAnimationFrame(helixRaf);
        helixRaf = 0;
    }

    function drawHydropathy(values) {
        const canvas = $('biolab-hydropathy-canvas');
        const empty = $('biolab-hydropathy-empty');
        const prepared = prepareCanvas(canvas);
        if (empty) empty.style.display = values && values.length ? 'none' : 'grid';
        if (!prepared) return;
        const { ctx, width, height } = prepared;
        ctx.clearRect(0, 0, width, height);
        if (!values || !values.length) return;

        const margin = { top: 16, right: 14, bottom: 26, left: 38 };
        const plotWidth = width - margin.left - margin.right;
        const plotHeight = height - margin.top - margin.bottom;
        if (plotWidth <= 0 || plotHeight <= 0) return;
        const yMin = -4.6;
        const yMax = 4.6;
        const toY = value => margin.top + ((yMax - value) / (yMax - yMin)) * plotHeight;
        const toX = index => margin.left + (index / Math.max(1, values.length - 1)) * plotWidth;

        // 疏水 / 亲水背景
        ctx.fillStyle = 'rgba(61,255,160,0.035)';
        ctx.fillRect(margin.left, margin.top, plotWidth, plotHeight / 2);
        ctx.fillStyle = 'rgba(64,224,255,0.035)';
        ctx.fillRect(margin.left, margin.top + plotHeight / 2, plotWidth, plotHeight / 2);

        ctx.strokeStyle = 'rgba(142,231,255,0.13)';
        ctx.lineWidth = 1;
        ctx.fillStyle = 'rgba(157,184,201,0.85)';
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        [-4, -2, 0, 2, 4].forEach(value => {
            const y = toY(value);
            ctx.beginPath();
            ctx.moveTo(margin.left, y);
            ctx.lineTo(width - margin.right, y);
            ctx.stroke();
            ctx.textAlign = 'right';
            ctx.fillText(value.toFixed(0), margin.left - 7, y + 4);
        });
        ctx.strokeStyle = 'rgba(64,224,255,0.42)';
        ctx.beginPath();
        ctx.moveTo(margin.left, toY(0));
        ctx.lineTo(width - margin.right, toY(0));
        ctx.stroke();

        // 9 残基滑动平均
        const windowSize = 4;
        const smoothed = values.map((item, index) => {
            let sum = 0;
            let count = 0;
            for (let i = Math.max(0, index - windowSize); i <= Math.min(values.length - 1, index + windowSize); i += 1) {
                sum += values[i].value;
                count += 1;
            }
            return sum / count;
        });

        const fill = ctx.createLinearGradient(0, margin.top, 0, margin.top + plotHeight);
        fill.addColorStop(0, 'rgba(61,255,160,0.20)');
        fill.addColorStop(0.5, 'rgba(64,224,255,0.03)');
        fill.addColorStop(1, 'rgba(64,224,255,0.16)');
        ctx.beginPath();
        smoothed.forEach((value, index) => {
            const x = toX(index);
            const y = toY(value);
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = '#3dffa0';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgba(61,255,160,0.7)';
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 曲线与零线之间的淡填充
        ctx.lineTo(toX(smoothed.length - 1), toY(0));
        ctx.lineTo(toX(0), toY(0));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.fillStyle = 'rgba(157,184,201,0.8)';
        ctx.textAlign = 'left';
        ctx.fillText('1', margin.left, height - 8);
        ctx.textAlign = 'right';
        ctx.fillText(String(values.length), width - margin.right, height - 8);
        ctx.textAlign = 'center';
        ctx.fillText('残基位置', margin.left + plotWidth / 2, height - 8);
    }

    /* ------------------------------------------------------------------ */
    /* 交互                                                                */
    /* ------------------------------------------------------------------ */

    function setPanel(panel) {
        if (PANELS.indexOf(panel) === -1) panel = 'dna';
        currentPanel = panel;
        document.querySelectorAll('.biolab-tab').forEach(tab => {
            const active = tab.dataset.panel === panel;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
        });
        document.querySelectorAll('.biolab-panel').forEach(section => {
            const active = section.dataset.panel === panel;
            section.classList.toggle('active', active);
            section.hidden = !active;
        });

        if (panel === 'dna') {
            requestAnimationFrame(() => {
                drawHelix(performance.now());
                startHelix();
            });
        } else {
            stopHelix();
        }
        if (panel === 'protein') {
            requestAnimationFrame(() => {
                if (proteinResult) drawHydropathy(proteinResult.hydropathy);
                else drawHydropathy([]);
            });
        }
    }

    function bindTabs() {
        const nav = $('biolab-tabs');
        if (!nav) return;
        nav.addEventListener('click', event => {
            const tab = event.target.closest('.biolab-tab');
            if (tab) setPanel(tab.dataset.panel);
        });
        nav.addEventListener('keydown', event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const tabs = Array.from(nav.querySelectorAll('.biolab-tab'));
            const current = tabs.findIndex(tab => tab.dataset.panel === currentPanel);
            const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
            tabs[next].focus();
            setPanel(tabs[next].dataset.panel);
        });
    }

    function bindCopyButtons() {
        document.querySelectorAll('[data-copy]').forEach(button => {
            button.addEventListener('click', () => {
                const key = button.dataset.copy;
                if (key === 'rna') copyText(dnaResult && dnaResult.rna, 'mRNA');
                else if (key === 'protein') copyText(dnaResult && dnaResult.protein, '蛋白质');
                else if (key === 'revcomp') copyText(dnaResult && dnaResult.reverseComplement, '反向互补序列');
            });
        });
    }

    function bindDNA() {
        const input = $('biolab-dna-input');
        if (!input) return;
        input.value = DEMO_DNA;
        input.addEventListener('input', debounce(renderDNA, 90));

        document.querySelectorAll('[data-dna-action]').forEach(button => {
            button.addEventListener('click', () => {
                const action = button.dataset.dnaAction;
                const current = CORE.analyzeDNA(input.value);
                if (action === 'demo') {
                    input.value = DEMO_DNA;
                } else if (action === 'clear') {
                    input.value = '';
                } else if (action === 'revcomp') {
                    if (!current.length) return showToast('请先输入序列');
                    input.value = current.reverseComplement;
                } else if (action === 'transcribe') {
                    if (!current.length) return showToast('请先输入序列');
                    input.value = current.rna;
                } else if (action === 'translate') {
                    if (!current.protein) return showToast('当前序列没有可翻译的密码子');
                    const proteinInput = $('biolab-protein-input');
                    if (proteinInput) proteinInput.value = current.protein.replace(/\*/g, '');
                    setPanel('protein');
                    renderProtein();
                    showToast('翻译结果已送入蛋白质分析');
                    return;
                }
                renderDNA();
            });
        });
    }

    function bindProtein() {
        const input = $('biolab-protein-input');
        if (!input) return;
        input.value = DEMO_PROTEIN;
        input.addEventListener('input', debounce(renderProtein, 90));
        document.querySelectorAll('[data-protein-action]').forEach(button => {
            button.addEventListener('click', () => {
                if (button.dataset.proteinAction === 'demo') input.value = DEMO_PROTEIN;
                else input.value = '';
                renderProtein();
            });
        });
    }

    function bindGenetics() {
        const parentA = $('biolab-parent-a');
        const parentB = $('biolab-parent-b');
        if (!parentA || !parentB) return;
        parentA.value = 'Aa';
        parentB.value = 'Aa';
        const update = debounce(renderGenetics, 120);
        parentA.addEventListener('input', update);
        parentB.addEventListener('input', update);
        document.querySelectorAll('[data-genetics-action]').forEach(button => {
            button.addEventListener('click', () => {
                const action = button.dataset.geneticsAction;
                if (action === 'demo-mono') {
                    parentA.value = 'Aa';
                    parentB.value = 'Aa';
                } else if (action === 'demo-di') {
                    parentA.value = 'AaBb';
                    parentB.value = 'AaBb';
                } else if (action === 'swap') {
                    const swap = parentA.value;
                    parentA.value = parentB.value;
                    parentB.value = swap;
                } else if (action === 'clear') {
                    parentA.value = '';
                    parentB.value = '';
                }
                renderGenetics();
            });
        });

        ['AA', 'Aa', 'aa'].forEach(key => {
            const input = $('biolab-hw-' + key);
            if (input) input.addEventListener('input', debounce(renderHardyWeinberg, 120));
        });
        const hwDemo = $('biolab-hw-demo');
        if (hwDemo) {
            hwDemo.addEventListener('click', () => {
                $('biolab-hw-AA').value = DEMO_HW.AA;
                $('biolab-hw-Aa').value = DEMO_HW.Aa;
                $('biolab-hw-aa').value = DEMO_HW.aa;
                renderHardyWeinberg();
            });
        }
    }

    function bindCodons() {
        const search = $('biolab-codon-search');
        if (search) search.addEventListener('input', debounce(renderCodonTable, 80));
        const grid = $('biolab-codon-grid');
        if (grid) {
            grid.addEventListener('click', event => {
                const codon = event.target.closest('[data-codon]');
                if (!codon) return;
                const info = CORE.codonInfo(codon.dataset.codon);
                copyText(codon.dataset.codon, info ? `${info.codon}（${info.name}）` : '密码子');
            });
        }
    }

    function bindResize() {
        if (resizeBound) return;
        resizeBound = true;
        window.addEventListener('resize', debounce(() => {
            if (!moduleVisible()) return;
            if (currentPanel === 'dna') drawHelix(performance.now());
            if (currentPanel === 'protein') drawHydropathy(proteinResult ? proteinResult.hydropathy : []);
        }, 140));
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) stopHelix();
            else if (currentPanel === 'dna' && moduleVisible()) startHelix();
        });
    }

    /* ------------------------------------------------------------------ */
    /* 初始化                                                              */
    /* ------------------------------------------------------------------ */

    function resolveRoot() {
        const direct = $('biolab-root');
        if (direct) return direct;
        const host = $('biolab-content') || $('biolab-container');
        if (!host) return null;
        const created = document.createElement('div');
        created.id = 'biolab-root';
        host.appendChild(created);
        return created;
    }

    function initBioLab() {
        if (initialized) return;
        const root = resolveRoot();
        if (!root) {
            console.warn('[biolab] 未找到生物实验室容器');
            return;
        }
        root.innerHTML = template();
        bindTabs();
        bindCopyButtons();
        bindDNA();
        bindProtein();
        bindGenetics();
        bindCodons();
        bindResize();
        renderDNA();
        renderProtein();
        renderGenetics();
        renderHardyWeinberg();
        renderCodonTable();
        initialized = true;
        setPanel('dna');
    }

    function bioLabActivate() {
        if (!initialized) initBioLab();
        if (!initialized) return;
        setPanel(currentPanel);
        requestAnimationFrame(() => {
            if (currentPanel === 'dna') {
                drawHelix(performance.now());
                startHelix();
            }
            if (currentPanel === 'protein') drawHydropathy(proteinResult ? proteinResult.hydropathy : []);
        });
    }

    function bioLabDeactivate() {
        stopHelix();
    }

    function bioLabSetSubmodule(panel) {
        if (!initialized) initBioLab();
        if (!initialized) return false;
        if (PANELS.indexOf(panel) === -1) return false;
        setPanel(panel);
        return true;
    }

    window.initBioLab = initBioLab;
    window.bioLabActivate = bioLabActivate;
    window.bioLabDeactivate = bioLabDeactivate;
    window.bioLabSetSubmodule = bioLabSetSubmodule;
    window.bioLabAnalyzeDNA = raw => CORE.analyzeDNA(raw);
})();
