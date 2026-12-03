#!/usr/bin/env node
/**
 * 生物实验室核心逻辑验证（无 DOM 依赖）。
 * 用法：node scripts/verify-biolab-core.mjs
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const core = require('../frontendciphertool/biolab/biolab-core.js');

let passed = 0;
const near = (actual, expected, tolerance, message) => {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected} ± ${tolerance}, got ${actual}`);
    passed += 1;
};
const equal = (actual, expected, message) => {
    assert.deepEqual(actual, expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    passed += 1;
};

// 序列清洗：FASTA 头、空白、数字与无效字符
const normalized = core.normalizeSequence('>demo sequence\nATGC 1234\nACGT\nZZ');
equal(normalized.sequence, 'ATGCACGT', 'normalizeSequence keeps ACGTU');
equal(normalized.invalid, ['Z'], 'normalizeSequence reports invalid chars');
equal(normalized.headers, ['demo sequence'], 'normalizeSequence keeps FASTA headers');

// 碱基操作
equal(core.reverseComplement('ATGC'), 'GCAT', 'reverseComplement DNA');
equal(core.reverseComplement('AUGC', true), 'GCAU', 'reverseComplement RNA');
equal(core.transcribe('ATGC'), 'AUGC', 'transcribe DNA to mRNA');
equal(core.gcContent('ATGC'), 50, 'gcContent');

// 翻译（标准遗传密码 + 终止密码子）
const demo = 'ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG';
equal(core.translate(demo), 'MAIVMGR*KGAR*', 'translate demo sequence');

// ORF：ATG 起始，TGA 终止，蛋白不含终止符
const orfs = core.findORFs(demo);
assert.ok(orfs.length >= 1, 'findORFs finds at least one ORF');
equal(orfs[0].protein, 'MAIVMGR', 'first ORF protein');
equal(orfs[0].frame, 1, 'first ORF frame');
equal(orfs[0].start, 0, 'first ORF start');
equal(orfs[0].end, 24, 'first ORF end');
equal(orfs[0].ntLength, 24, 'first ORF nucleotide length');
passed += 1;

// 物性估算
near(core.meltingTemperature('ATGC'), 12, 1e-9, 'Wallace Tm');
near(core.singleStrandMass('A'), 251.25, 1e-6, 'ssDNA mass of A');
near(core.meltingTemperature('GCGCGCGCGCGCGCGCGCGC'), 72.28, 1e-9, 'long-sequence Tm');
near(core.analyzeDNA(demo).gc, (22 / 39) * 100, 1e-9, 'demo GC content');

// RNA 反向互补与分子量
const rna = core.analyzeDNA('AUGC');
equal(rna.type, 'rna', 'RNA detected');
equal(rna.reverseComplement, 'GCAU', 'RNA reverse complement keeps U');
near(rna.mass, 1223.81, 1e-6, 'RNA single-strand mass');

// 蛋白质
const alanine = core.analyzeProtein('A');
near(alanine.mass, 89.09404, 1e-4, 'single alanine mass');
near(alanine.pI, 6.1, 0.2, 'single alanine pI');
const protein = core.analyzeProtein('MKWVTFISLLFLFSSAYSRGVFRR');
equal(protein.length, 24, 'protein length');
near(protein.gravy, 0.6375, 1e-4, 'protein GRAVY');
equal(core.analyzeProtein('AXZ').invalid, [], 'non-canonical residues are accepted');

// 孟德尔遗传
const mono = core.punnett('Aa', 'Aa');
equal(mono.error, undefined, 'monohybrid cross is valid');
equal(mono.gametesA.map(g => g.label).sort(), ['A', 'a'], 'monohybrid gametes');
const genotypeRatio = mono.genotypes.map(g => `${g.key}:${Math.round(g.prob * 100)}`).sort();
equal(genotypeRatio, ['AA:25', 'Aa:50', 'aa:25'], 'monohybrid genotype ratio');
const phenotypeRatio = mono.phenotypes.map(p => `${p.label}:${Math.round(p.prob * 100)}`).sort();
equal(phenotypeRatio, ['A_:75', 'aa:25'], 'monohybrid phenotype ratio');

const homozygous = core.punnett('AA', 'Aa');
equal(homozygous.parents, ['AA', 'Aa'], 'homozygous parent displayed with both alleles');
equal(homozygous.cells.length, 2, 'AA x Aa grid has two combinations');
const homozygousGenotypes = homozygous.genotypes.map(g => `${g.key}:${Math.round(g.prob * 100)}`).sort();
equal(homozygousGenotypes, ['AA:50', 'Aa:50'], 'AA x Aa genotype ratio');

const dihybrid = core.punnett('AaBb', 'AaBb');
equal(dihybrid.cells.length, 16, 'dihybrid Punnett cell count');
const dihybridPhenotypes = dihybrid.phenotypes.map(p => `${p.label}:${Math.round(p.prob * 100)}`).sort();
equal(dihybridPhenotypes, ['A_ B_:56', 'A_ bb:19', 'aa B_:19', 'aa bb:6'], 'dihybrid 9:3:3:1 ratio');
assert.equal(core.punnett('Aa', 'Bb').error !== undefined, true, 'mismatched allele letters rejected');
assert.equal(core.punnett('AB', 'Aa').error !== undefined, true, 'different letters within one gene rejected');
assert.equal(core.punnett('Aa', 'A').error !== undefined, true, 'odd-length genotype rejected');
passed += 1;

// Hardy-Weinberg
const hw = core.hardyWeinberg({ AA: 25, Aa: 50, aa: 25 });
near(hw.p, 0.5, 1e-12, 'Hardy-Weinberg p');
near(hw.q, 0.5, 1e-12, 'Hardy-Weinberg q');
near(hw.expected.AA, 0.25, 1e-12, 'Hardy-Weinberg AA frequency');
equal(core.hardyWeinberg({ AA: 0, Aa: 0, aa: 0 }).error !== undefined, true, 'empty Hardy-Weinberg rejected');
passed += 1;

// 密码子表
const codons = core.getCodonTable();
equal(codons.length, 64, 'codon table size');
equal(new Set(codons.map(c => c.codon)).size, 64, 'codon table unique');
equal(codons.find(c => c.codon === 'ATG').three, 'Met', 'ATG is Met');
equal(codons.filter(c => c.isStop).map(c => c.codon).sort(), ['TAA', 'TAG', 'TGA'], 'stop codons');
equal(core.codonInfo('AUG').three, 'Met', 'codonInfo accepts RNA');

console.log(`✓ biolab core checks passed (${passed} assertions)`);
