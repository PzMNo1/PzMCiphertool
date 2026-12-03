/**
 * 生物实验室 · 纯计算核心
 *
 * 这里只放不依赖 DOM 的序列 / 遗传学计算，方便被 biolab.js 复用，
 * 也方便用 `node scripts/verify-biolab-core.mjs` 直接验证。
 * 浏览器中挂到 window.BioLabCore，Node 中通过 module.exports 导出。
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module && module.exports) module.exports = api;
    if (root) root.BioLabCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DNA_BASES = ['A', 'T', 'G', 'C'];
    const RNA_BASES = ['A', 'U', 'G', 'C'];
    const WATER_MASS = 18.01524;
    const SS_DNA_OFFSET = 61.96;

    // 标准遗传密码（DNA 写法），并标注氨基酸中文名与理化分组。
    const AA_INFO = {
        A: { three: 'Ala', name: '丙氨酸', group: 'hydrophobic' },
        R: { three: 'Arg', name: '精氨酸', group: 'positive' },
        N: { three: 'Asn', name: '天冬酰胺', group: 'polar' },
        D: { three: 'Asp', name: '天冬氨酸', group: 'negative' },
        C: { three: 'Cys', name: '半胱氨酸', group: 'polar' },
        E: { three: 'Glu', name: '谷氨酸', group: 'negative' },
        Q: { three: 'Gln', name: '谷氨酰胺', group: 'polar' },
        G: { three: 'Gly', name: '甘氨酸', group: 'special' },
        H: { three: 'His', name: '组氨酸', group: 'positive' },
        I: { three: 'Ile', name: '异亮氨酸', group: 'hydrophobic' },
        L: { three: 'Leu', name: '亮氨酸', group: 'hydrophobic' },
        K: { three: 'Lys', name: '赖氨酸', group: 'positive' },
        M: { three: 'Met', name: '甲硫氨酸', group: 'hydrophobic' },
        F: { three: 'Phe', name: '苯丙氨酸', group: 'hydrophobic' },
        P: { three: 'Pro', name: '脯氨酸', group: 'hydrophobic' },
        S: { three: 'Ser', name: '丝氨酸', group: 'polar' },
        T: { three: 'Thr', name: '苏氨酸', group: 'polar' },
        W: { three: 'Trp', name: '色氨酸', group: 'hydrophobic' },
        Y: { three: 'Tyr', name: '酪氨酸', group: 'hydrophobic' },
        V: { three: 'Val', name: '缬氨酸', group: 'hydrophobic' },
        '*': { three: 'Stop', name: '终止', group: 'stop' }
    };

    const GROUP_LABELS = {
        hydrophobic: '疏水',
        polar: '极性',
        positive: '正电',
        negative: '负电',
        special: '特殊',
        stop: '终止'
    };

    // 密码子 -> 氨基酸（标准遗传密码，DNA 字母）
    const CODON_AA = {
        TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L',
        TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S',
        TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*',
        TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W',
        CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
        CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
        CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
        CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
        ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M',
        ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T',
        AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K',
        AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R',
        GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
        GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
        GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
        GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G'
    };

    const CODON_ORDER = Object.keys(CODON_AA);

    // 20 种标准氨基酸的残基平均质量（Da）
    const RESIDUE_MASS = {
        A: 71.0788, R: 156.1875, N: 114.1038, D: 115.0886,
        C: 103.1388, E: 129.1155, Q: 128.1307, G: 57.0519,
        H: 137.1411, I: 113.1594, L: 113.1594, K: 128.1741,
        M: 131.1926, F: 147.1766, P: 97.1167, S: 87.0782,
        T: 101.1051, W: 186.2132, Y: 163.1760, V: 99.1326
    };

    // 非标准氨基酸的近似残基质量，保证含 B/Z/X/U/O 的序列也能估算
    const NONCANONICAL_MASS = { B: 114.5962, Z: 128.6231, X: 110, U: 150.0388, O: 237.3018 };

    // Kyte-Doolittle 疏水性标度
    const HYDROPATHY = {
        A: 1.8, R: -4.5, N: -3.5, D: -3.5, C: 2.5,
        E: -3.5, Q: -3.5, G: -0.4, H: -3.2, I: 4.5,
        L: 3.8, K: -3.9, M: 1.9, F: 2.8, P: -1.6,
        S: -0.8, T: -0.7, W: -0.9, Y: -1.3, V: 4.2
    };

    // 近似 pKa（EMBOSS 常用值），用于估算等电点
    const PKA = {
        nTerm: 8.6,
        cTerm: 3.6,
        D: 3.9,
        E: 4.1,
        C: 8.5,
        Y: 10.1,
        H: 6.5,
        K: 10.8,
        R: 12.5
    };

    // DNA / RNA 单核苷酸残基质量（用于单链分子量估算）
    const NUCLEOTIDE_MASS = {
        DNA: { A: 313.21, T: 304.2, C: 289.18, G: 329.21 },
        RNA: { A: 329.21, U: 306.17, C: 305.18, G: 345.21 }
    };

    const VALID_DNA = /^[ACGTU]$/;
    const VALID_AA = /^[ACDEFGHIKLMNPQRSTVWY*BZXUO]$/;
    const CANONICAL_AA = 'ACDEFGHIKLMNPQRSTVWY';

    function sequenceLines(raw) {
        return String(raw == null ? '' : raw).split(/\r?\n/);
    }

    /** 清洗 DNA/RNA 输入：支持 FASTA 头、空白与行内数字，返回无效字符。 */
    function normalizeSequence(raw) {
        const headers = [];
        const chars = [];
        const invalid = new Set();
        sequenceLines(raw).forEach(line => {
            const trimmed = line.trim();
            if (!trimmed) return;
            if (trimmed.startsWith('>')) {
                headers.push(trimmed.slice(1).trim());
                return;
            }
            for (const ch of trimmed.toUpperCase()) {
                if (/\s/.test(ch) || /[0-9]/.test(ch)) continue;
                if (VALID_DNA.test(ch)) chars.push(ch);
                else invalid.add(ch);
            }
        });
        const sequence = chars.join('');
        const hasT = sequence.includes('T');
        const hasU = sequence.includes('U');
        const type = sequence.length === 0 ? 'empty' : (hasT && hasU ? 'mixed' : (hasU ? 'rna' : 'dna'));
        return {
            sequence,
            type,
            invalid: Array.from(invalid),
            headers,
            hasT,
            hasU
        };
    }

    /** 清洗蛋白质输入。 */
    function normalizeProtein(raw) {
        const headers = [];
        const chars = [];
        const invalid = new Set();
        sequenceLines(raw).forEach(line => {
            const trimmed = line.trim();
            if (!trimmed) return;
            if (trimmed.startsWith('>')) {
                headers.push(trimmed.slice(1).trim());
                return;
            }
            for (const ch of trimmed.toUpperCase()) {
                if (/\s/.test(ch) || /[0-9]/.test(ch)) continue;
                if (VALID_AA.test(ch)) chars.push(ch);
                else invalid.add(ch);
            }
        });
        return {
            sequence: chars.join(''),
            invalid: Array.from(invalid),
            headers
        };
    }

    /** 以 DNA 字母做后续分析（RNA 的 U 视作 T）。 */
    function asDNA(sequence) {
        return String(sequence || '').toUpperCase().replace(/U/g, 'T');
    }

    function countBases(dnaSequence) {
        const counts = { A: 0, T: 0, G: 0, C: 0 };
        for (const ch of asDNA(dnaSequence)) {
            if (ch in counts) counts[ch] += 1;
        }
        return counts;
    }

    function gcContent(sequence) {
        const dna = asDNA(sequence);
        if (!dna.length) return 0;
        let gc = 0;
        for (const ch of dna) {
            if (ch === 'G' || ch === 'C') gc += 1;
        }
        return (gc / dna.length) * 100;
    }

    function complement(sequence, rna) {
        const src = String(sequence || '').toUpperCase();
        const isRna = rna == null ? src.includes('U') && !src.includes('T') : !!rna;
        let out = '';
        for (const ch of src) {
            switch (ch) {
                case 'A': out += isRna ? 'U' : 'T'; break;
                case 'T': out += 'A'; break;
                case 'U': out += 'A'; break;
                case 'C': out += 'G'; break;
                case 'G': out += 'C'; break;
                default: out += ch;
            }
        }
        return out;
    }

    function reverseComplement(sequence, rna) {
        return complement(sequence, rna).split('').reverse().join('');
    }

    function transcribe(sequence) {
        return String(sequence || '').toUpperCase().replace(/U/g, 'T').replace(/T/g, 'U');
    }

    /** 翻译：忽略末尾不足 3 个碱基的尾巴；遇到终止密码子记为 `*`。 */
    function translate(sequence, options) {
        const opts = options || {};
        const dna = asDNA(sequence);
        let protein = '';
        for (let i = 0; i + 3 <= dna.length; i += 3) {
            const codon = dna.slice(i, i + 3);
            const aa = CODON_AA[codon];
            protein += aa || 'X';
            if (opts.stopAtStop && aa === '*') break;
        }
        return protein;
    }

    /**
     * 在双链上寻找开放阅读框（ATG 起始、终止密码子结束）。
     * protein 不包含终止密码子；ntLength 包含终止密码子。
     */
    function findORFs(sequence, options) {
        const opts = Object.assign({ minAA: 6, limit: 50 }, options || {});
        const dna = asDNA(sequence);
        if (dna.length < 6) return [];
        const results = [];

        const scan = (strand, reverse) => {
            for (let frame = 0; frame < 3; frame += 1) {
                let start = null;
                for (let i = frame; i + 3 <= strand.length; i += 3) {
                    const codon = strand.slice(i, i + 3);
                    if (start == null && codon === 'ATG') {
                        start = i;
                    } else if (start != null && (codon === 'TAA' || codon === 'TAG' || codon === 'TGA')) {
                        const stop = i + 3;
                        const protein = translate(strand.slice(start, i));
                        if (protein.length >= opts.minAA) {
                            const ntLength = stop - start;
                            const plusStart = reverse ? dna.length - stop : start;
                            const plusEnd = reverse ? dna.length - start : stop;
                            results.push({
                                strand,
                                frame: reverse ? -frame - 1 : frame + 1,
                                start: plusStart,
                                end: plusEnd,
                                ntLength,
                                protein,
                                aaLength: protein.length
                            });
                        }
                        start = null;
                    }
                }
            }
        };

        scan(dna, false);
        scan(reverseComplement(dna, false), true);
        results.sort((a, b) => b.aaLength - a.aaLength || a.start - b.start);
        return results.slice(0, opts.limit);
    }

    /** Wallace 规则（短序列）或 GC 比例公式（长序列）估算解链温度。 */
    function meltingTemperature(sequence) {
        const dna = asDNA(sequence);
        if (!dna.length) return null;
        const counts = countBases(dna);
        if (dna.length <= 13) {
            return 2 * (counts.A + counts.T) + 4 * (counts.G + counts.C);
        }
        return 64.9 + (41 * (counts.G + counts.C - 16.4)) / dna.length;
    }

    /** 单链核酸分子量（Da）。 */
    function singleStrandMass(sequence, type) {
        const src = String(sequence || '').toUpperCase();
        const isRna = type ? type === 'rna' : src.includes('U') && !src.includes('T');
        const table = isRna ? NUCLEOTIDE_MASS.RNA : NUCLEOTIDE_MASS.DNA;
        let mass = 0;
        for (const ch of src) {
            if (table[ch]) mass += table[ch];
        }
        return mass > 0 ? mass - SS_DNA_OFFSET : 0;
    }

    /** DNA 面板的聚合分析。 */
    function analyzeDNA(raw) {
        const normalized = normalizeSequence(raw);
        const sequence = normalized.sequence;
        const dna = asDNA(sequence);
        const counts = countBases(dna);
        const length = sequence.length;
        const isRna = normalized.type === 'rna';
        const protein = translate(dna);
        const orfs = findORFs(dna);
        const complementSequence = complement(dna, isRna);
        const reverseComplementSequence = reverseComplement(dna, isRna);
        return {
            normalized,
            sequence,
            dna,
            type: normalized.type,
            invalid: normalized.invalid,
            headers: normalized.headers,
            length,
            counts,
            gc: gcContent(dna),
            tm: meltingTemperature(dna),
            mass: singleStrandMass(isRna ? sequence : dna, isRna ? 'rna' : 'dna'),
            complement: complementSequence,
            reverseComplement: reverseComplementSequence,
            rna: transcribe(dna),
            protein,
            orfs,
            baseCounts: {
                A: counts.A,
                T: counts.T,
                G: counts.G,
                C: counts.C,
                U: isRna ? normalized.sequence.split('').filter(ch => ch === 'U').length : 0
            }
        };
    }

    function netCharge(sequence, pH) {
        const counts = { D: 0, E: 0, C: 0, Y: 0, H: 0, K: 0, R: 0 };
        for (const ch of sequence) {
            if (ch in counts) counts[ch] += 1;
        }
        const positive = {
            nTerm: 1 / (1 + Math.pow(10, pH - PKA.nTerm)),
            K: counts.K / (1 + Math.pow(10, pH - PKA.K)),
            R: counts.R / (1 + Math.pow(10, pH - PKA.R)),
            H: counts.H / (1 + Math.pow(10, pH - PKA.H))
        };
        const negative = {
            cTerm: 1 / (1 + Math.pow(10, PKA.cTerm - pH)),
            D: counts.D / (1 + Math.pow(10, PKA.D - pH)),
            E: counts.E / (1 + Math.pow(10, PKA.E - pH)),
            C: counts.C / (1 + Math.pow(10, PKA.C - pH)),
            Y: counts.Y / (1 + Math.pow(10, PKA.Y - pH))
        };
        return Object.values(positive).reduce((a, b) => a + b, 0) -
            Object.values(negative).reduce((a, b) => a + b, 0);
    }

    /** 二分法估算等电点（近似值）。 */
    function isoelectricPoint(sequence) {
        const seq = String(sequence || '').toUpperCase();
        if (!seq.length) return null;
        let low = 0;
        let high = 14;
        for (let i = 0; i < 80; i += 1) {
            const mid = (low + high) / 2;
            if (netCharge(seq, mid) > 0) low = mid;
            else high = mid;
        }
        return (low + high) / 2;
    }

    /** 蛋白质面板的聚合分析。 */
    function analyzeProtein(raw) {
        const normalized = normalizeProtein(raw);
        const sequence = normalized.sequence;
        const counts = {};
        CANONICAL_AA.split('').forEach(aa => { counts[aa] = 0; });
        let mass = 0;
        const hydropathy = [];
        let hydropathySum = 0;
        for (const aa of sequence) {
            if (counts[aa] != null) counts[aa] += 1;
            const residue = RESIDUE_MASS[aa] != null ? RESIDUE_MASS[aa] : NONCANONICAL_MASS[aa];
            if (residue != null) mass += residue;
            if (HYDROPATHY[aa] != null) {
                hydropathy.push({ aa, value: HYDROPATHY[aa] });
                hydropathySum += HYDROPATHY[aa];
            }
        }
        const length = sequence.length;
        return {
            normalized,
            sequence,
            invalid: normalized.invalid,
            headers: normalized.headers,
            length,
            mass: length ? mass + WATER_MASS : 0,
            pI: isoelectricPoint(sequence),
            gravy: hydropathy.length ? hydropathySum / hydropathy.length : null,
            aromaticity: length ? (counts.F + counts.W + counts.Y) / length : 0,
            counts,
            hydropathy
        };
    }

    function alleleEntries(genotype) {
        const entries = [];
        for (let i = 0; i < genotype.length; i += 2) {
            const first = genotype[i];
            const second = genotype[i + 1];
            const letter = first.toUpperCase();
            entries.push({ letter, alleles: [first, second] });
        }
        return entries;
    }

    function genotypeDisplay(alleles) {
        return alleles.map(part => {
            const arr = part.split('');
            arr.sort((a, b) => {
                const au = a === a.toUpperCase();
                const bu = b === b.toUpperCase();
                if (au !== bu) return au ? -1 : 1;
                return a.localeCompare(b);
            });
            return arr.join('');
        }).join('');
    }

    function phenotypeDisplay(alleles) {
        // 标准写法：显性基因写作 A_（下划线代表任意等位基因），隐性写作 aa。
        return alleles.map(part => {
            const dominant = part.split('').find(ch => /[A-Z]/.test(ch));
            return dominant ? dominant + '_' : part.toLowerCase();
        }).join(' ');
    }

    function cartesian(groups) {
        return groups.reduce((acc, group) => {
            const next = [];
            acc.forEach(prefix => {
                group.forEach(item => next.push(prefix.concat(item)));
            });
            return next;
        }, [[]]);
    }

    /** 单基因 / 双基因孟德尔杂交（Punnett 方格）。 */
    function punnett(parentA, parentB) {
        const a = String(parentA || '').trim();
        const b = String(parentB || '').trim();
        if (!/^[A-Za-z]+$/.test(a) || !/^[A-Za-z]+$/.test(b)) {
            return { error: '基因型只能包含字母，例如 Aa 或 AaBb' };
        }
        if (a.length % 2 !== 0 || b.length % 2 !== 0) {
            return { error: '每个基因需要两个等位基因，例如 Aa' };
        }
        if (a.length !== b.length) {
            return { error: '亲本基因型数量不同，请都填单基因（Aa）或都填双基因（AaBb）' };
        }
        if (a.length > 4) {
            return { error: 'MVP 先支持单基因和双基因杂交' };
        }
        for (let i = 0; i < a.length; i += 2) {
            if (a[i].toLowerCase() !== a[i + 1].toLowerCase()) {
                return { error: `亲本 A 第 ${i / 2 + 1} 对等位基因必须使用同一字母（如 Aa）` };
            }
            if (b[i].toLowerCase() !== b[i + 1].toLowerCase()) {
                return { error: `亲本 B 第 ${i / 2 + 1} 对等位基因必须使用同一字母（如 Aa）` };
            }
        }
        const genesA = alleleEntries(a);
        const genesB = alleleEntries(b);
        for (let i = 0; i < genesA.length; i += 1) {
            const letters = [genesA[i].letter, genesB[i].letter];
            if (letters[0] !== letters[1]) {
                return { error: `第 ${i + 1} 对等位基因字母不一致，请使用相同字母（如 Aa × Aa）` };
            }
        }

        const makeGametes = genes => {
            const options = genes.map(gene => gene.alleles.length === 2
                ? [{ allele: gene.alleles[0], prob: 0.5 }, { allele: gene.alleles[1], prob: 0.5 }]
                : [{ allele: gene.alleles[0], prob: 1 }]);
            const combos = cartesian(options.map(opts => opts.map(o => o))).map(combo => ({
                alleles: combo.map(o => o.allele),
                prob: combo.reduce((p, o) => p * o.prob, 1)
            }));
            const unique = new Map();
            combos.forEach(combo => {
                const key = combo.alleles.join('');
                if (!unique.has(key)) unique.set(key, { alleles: combo.alleles, prob: 0, label: key });
                unique.get(key).prob += combo.prob;
            });
            return Array.from(unique.values());
        };

        const gametesA = makeGametes(genesA);
        const gametesB = makeGametes(genesB);
        const cells = [];
        gametesA.forEach(ga => {
            gametesB.forEach(gb => {
                const alleles = ga.alleles.map((allele, i) => allele + gb.alleles[i]);
                cells.push({
                    row: ga.label,
                    col: gb.label,
                    alleles,
                    genotype: genotypeDisplay(alleles),
                    phenotype: phenotypeDisplay(alleles),
                    prob: ga.prob * gb.prob
                });
            });
        });

        const groupBy = (key, labelKey) => {
            const map = new Map();
            cells.forEach(cell => {
                const k = cell[key];
                if (!map.has(k)) map.set(k, { key: k, label: cell[labelKey], prob: 0, count: 0 });
                map.get(k).prob += cell.prob;
                map.get(k).count += 1;
            });
            return Array.from(map.values()).sort((x, y) => y.prob - x.prob);
        };

        return {
            parents: [genotypeDisplay(genesA.map(g => g.alleles.join(''))), genotypeDisplay(genesB.map(g => g.alleles.join('')))],
            genes: genesA.map(gene => ({ letter: gene.letter, alleles: gene.alleles })),
            gametesA,
            gametesB,
            cells,
            genotypes: groupBy('genotype', 'genotype'),
            phenotypes: groupBy('phenotype', 'phenotype')
        };
    }

    /** Hardy-Weinberg 平衡：输入三种基因型个体数。 */
    function hardyWeinberg(input) {
        const AA = Math.max(0, Math.floor(Number(input && input.AA) || 0));
        const Aa = Math.max(0, Math.floor(Number(input && input.Aa) || 0));
        const aa = Math.max(0, Math.floor(Number(input && input.aa) || 0));
        const total = AA + Aa + aa;
        if (!total) return { error: '请输入至少一个个体的基因型计数' };
        const p = (2 * AA + Aa) / (2 * total);
        const q = 1 - p;
        const expected = {
            AA: p * p,
            Aa: 2 * p * q,
            aa: q * q
        };
        return {
            total,
            p,
            q,
            expected,
            expectedCounts: {
                AA: expected.AA * total,
                Aa: expected.Aa * total,
                aa: expected.aa * total
            }
        };
    }

    function getCodonTable() {
        return CODON_ORDER.map(codon => {
            const aa = CODON_AA[codon];
            const info = AA_INFO[aa];
            return {
                codon,
                aa,
                three: info.three,
                name: info.name,
                group: info.group,
                groupLabel: GROUP_LABELS[info.group],
                isStart: codon === 'ATG',
                isStop: aa === '*'
            };
        });
    }

    function codonInfo(codon) {
        const key = asDNA(codon);
        const aa = CODON_AA[key];
        if (!aa) return null;
        return Object.assign({ codon: key, aa }, AA_INFO[aa], { groupLabel: GROUP_LABELS[AA_INFO[aa].group] });
    }

    return {
        AA_INFO,
        GROUP_LABELS,
        CODON_AA,
        CODON_ORDER,
        RESIDUE_MASS,
        HYDROPATHY,
        PKA,
        normalizeSequence,
        normalizeProtein,
        asDNA,
        countBases,
        gcContent,
        complement,
        reverseComplement,
        transcribe,
        translate,
        findORFs,
        meltingTemperature,
        singleStrandMass,
        analyzeDNA,
        netCharge,
        isoelectricPoint,
        analyzeProtein,
        punnett,
        hardyWeinberg,
        getCodonTable,
        codonInfo
    };
});
