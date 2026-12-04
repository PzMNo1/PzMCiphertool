/**
 * 加密实验室 · 经典区「生物序列转换」卡片
 * 复用生物实验室里最常用的几种序列转换：互补、反向互补、转录、翻译。
 * 计算完全在浏览器本地完成；卡片从经典区共享主输入框读取序列。
 */
(function () {
    'use strict';

    const SECTION = 'mimaqu';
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

    const mainInput = () => document.querySelector('#mimaqu #mainInput')?.value || '';
    const setResult = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text == null ? '' : String(text);
    };

    function normalize(raw) {
        const chars = [];
        const invalid = new Set();
        String(raw || '').split(/\r?\n/).forEach(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('>')) return;
            for (const ch of trimmed.toUpperCase()) {
                if (/\s/.test(ch) || /[0-9]/.test(ch)) continue;
                if (/^[ACGTU]$/.test(ch)) chars.push(ch);
                else invalid.add(ch);
            }
        });
        const sequence = chars.join('');
        const hasT = sequence.includes('T');
        const hasU = sequence.includes('U');
        return {
            sequence,
            invalid: Array.from(invalid),
            type: !sequence ? 'empty' : (hasT && hasU ? 'mixed' : (hasU ? 'rna' : 'dna'))
        };
    }

    function asDNA(sequence) {
        return String(sequence || '').toUpperCase().replace(/U/g, 'T');
    }

    function complement(sequence, isRna) {
        let out = '';
        for (const ch of String(sequence || '').toUpperCase()) {
            if (ch === 'A') out += isRna ? 'U' : 'T';
            else if (ch === 'T' || ch === 'U') out += 'A';
            else if (ch === 'C') out += 'G';
            else if (ch === 'G') out += 'C';
        }
        return out;
    }

    function reverseComplement(sequence, isRna) {
        return complement(sequence, isRna).split('').reverse().join('');
    }

    function transcribe(sequence) {
        return String(sequence || '').toUpperCase().replace(/U/g, 'T').replace(/T/g, 'U');
    }

    function translate(sequence) {
        const dna = asDNA(sequence);
        let protein = '';
        for (let i = 0; i + 3 <= dna.length; i += 3) {
            protein += CODON_AA[dna.slice(i, i + 3)] || 'X';
        }
        return protein;
    }

    function formatSequence(sequence, width) {
        if (!sequence) return '';
        const size = width || 60;
        const chunks = [];
        for (let i = 0; i < sequence.length; i += size) chunks.push(sequence.slice(i, i + size));
        return chunks.join('\n');
    }

    window.registerCard({
        id: 'bioSequenceConvert',
        badge: '生物序列转换 Bio Sequence Convert',
        section: SECTION,
        needsMainInput: true,
        resultId: 'bioConvertResult',
        listens: ['bioConvertMode'],
        compute() {
            const raw = mainInput();
            if (!raw.trim()) {
                setResult('bioConvertResult', '');
                return;
            }
            const normalized = normalize(raw);
            if (!normalized.sequence) {
                setResult('bioConvertResult', '未识别到 A / T / G / C / U 碱基');
                return;
            }
            const mode = document.getElementById('bioConvertMode')?.value || 'revcomp';
            const isRna = normalized.type === 'rna';
            const lines = [];
            if (normalized.invalid.length) {
                lines.push(`已忽略无效字符：${normalized.invalid.join(' ')}`);
            }
            if (normalized.type === 'mixed') {
                lines.push('同时检测到 T 和 U，按 DNA 处理。');
            }

            if (mode === 'revcomp') {
                lines.push(`反向互补：\n${formatSequence(reverseComplement(normalized.sequence, isRna))}`);
            } else if (mode === 'complement') {
                lines.push(`互补：\n${formatSequence(complement(normalized.sequence, isRna))}`);
            } else if (mode === 'transcribe') {
                lines.push(`mRNA：\n${formatSequence(transcribe(normalized.sequence))}`);
            } else if (mode === 'translate') {
                lines.push(`蛋白质（* = 终止）：\n${formatSequence(translate(normalized.sequence))}`);
            } else {
                lines.push(`mRNA：\n${formatSequence(transcribe(normalized.sequence))}`);
                lines.push(`蛋白质（* = 终止）：\n${formatSequence(translate(normalized.sequence))}`);
            }
            setResult('bioConvertResult', lines.join('\n\n'));
        }
    });
})();
