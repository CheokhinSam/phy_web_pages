/**
 * SIUnitsKit — SI 單位換算與科學記號（全選擇題版）純物理／題庫與判分核心
 *
 * 使用者：phypractice/si-units.html（透過 si-units-app.js 呼叫）
 *         .github/scripts/headless/verify/verify-si-units.js
 *
 * 無任何 DOM 依賴，Node 可直接以 new Function 載入驗證。
 */
var SIUnitsKit = (function () {
    'use strict';

    // ======================================================================
    // 詞頭與類別常數
    // ======================================================================
    const PREFIXES = [
        { key: 'G',  sym: 'G',   tex: '\\text{G}',   exp:  9, name: '吉（giga）' },
        { key: 'M',  sym: 'M',   tex: '\\text{M}',   exp:  6, name: '兆（mega）' },
        { key: 'k',  sym: 'k',   tex: '\\text{k}',   exp:  3, name: '千（kilo）' },
        { key: '',   sym: '',    tex: '',            exp:  0, name: '基準單位' },
        { key: 'c',  sym: 'c',   tex: '\\text{c}',   exp: -2, name: '釐（centi）' },
        { key: 'm',  sym: 'm',   tex: '\\text{m}',   exp: -3, name: '毫（milli）' },
        { key: 'mu', sym: 'μ',   tex: '\\mu ',       exp: -6, name: '微（micro）' },
        { key: 'n',  sym: 'n',   tex: '\\text{n}',   exp: -9, name: '奈（nano）' },
    ];

    const PREFIX_MAP = {};
    for (const p of PREFIXES) PREFIX_MAP[p.key] = p;

    const CATEGORIES = ['prefix', 'scinot', 'compound', 'dimension'];

    const CATEGORY_LABEL = {
        prefix:    'SI 詞頭換算',
        scinot:    '科學記號轉換',
        compound:  '複合單位換算',
        dimension: '量綱與因次檢查',
    };

    const REVIEW_TOPICS = {
        prefix: {
            num: '01',
            title: 'SI 詞頭換算',
            summary: '在 G、M、k、c、m、μ、n 等倍率之間換算。',
            desc: '每個 SI 詞頭都代表一個 10 的整數次方。換算時把原本與目標詞頭都改寫成 10 的次方，數值乘上兩者的次方差，即可在不改變實際物理量的前提下換成目標單位。',
            diagram: {
                src: '/phypractice/assets/img/si-prefix-ladder.svg',
                alt: 'SI 詞頭換算倍率階梯圖：相鄰詞頭向右乘以 10³、向左乘以 10⁻³',
            },
            equations: [
                '450\\,\\text{nm} = 450 \\times 10^{-9 - (-6)}\\,\\mu\\text{m} = 0.45\\,\\mu\\text{m}',
                '1\\,\\text{\\AA} = 10^{-10}\\,\\text{m} = 0.1\\,\\text{nm}',
            ],
        },
        scinot: {
            num: '02',
            title: '科學記號轉換',
            summary: '一般小數與標準科學記號雙向轉換。',
            desc: '物理量常出現極大或極小的數值，科學記號將非零數寫成一個介於 1 與 10 之間的前數乘上 10 的整數次方。若前數超出範圍，數值雖相同，仍須移動小數點並同步調整次方以化成標準形式。',
            equations: [
                'N = a \\times 10^{n}, \\quad 1 \\le |a| < 10,\\; n \\in \\mathbb{Z}',
                '42 \\times 10^{2} = 4.2 \\times 10^{3}',
                '0.00042 = 4.2 \\times 10^{-4}',
            ],
        },
        compound: {
            num: '03',
            title: '複合單位換算',
            summary: '速度、面積、體積、密度與電能單位。',
            desc: '複合單位由多個基本單位乘除或次方組成，換算時須對每個組成單位分別代入倍率並保留原本的次方——例如面積的長度倍率要平方、體積要立方，速度與密度則同時換算分子與分母。',
            equations: [
                '1\\,\\text{m/s} = \\dfrac{10^{-3}\\,\\text{km}}{(1/3600)\\,\\text{h}} = 3.6\\,\\text{km/h}',
                '1\\,\\text{cm}^{2} = (10^{-2}\\,\\text{m})^{2} = 10^{-4}\\,\\text{m}^{2}',
                '1\\,\\text{cm}^{3} = (10^{-2}\\,\\text{m})^{3} = 10^{-6}\\,\\text{m}^{3},\\quad 1\\,\\text{L} = 10^{-3}\\,\\text{m}^{3}',
                '1\\,\\text{g/cm}^{3} = \\dfrac{10^{-3}\\,\\text{kg}}{10^{-6}\\,\\text{m}^{3}} = 10^{3}\\,\\text{kg/m}^{3},\\quad 1\\,\\text{kW}\\!\\cdot\\!\\text{h} = 3.6\\,\\text{MJ}',
            ],
        },
        dimension: {
            num: '04',
            title: '量綱與因次檢查',
            summary: '拆回基本單位 kg、m、s、A 檢查公式。',
            desc: '任何導出單位都能依物理定義拆解成 SI 基本單位（kg、m、s、A）。合理的物理方程式中，等號兩邊與相加減的每一項必具有相同因次，可藉此檢查公式是否正確。',
            equations: [
                'F = ma \\;\\Rightarrow\\; [\\text{N}] = \\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}',
                'W = Fs \\;\\Rightarrow\\; [\\text{J}] = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}',
                'P = \\dfrac{W}{t} \\;\\Rightarrow\\; [\\text{W}] = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}',
                'p = \\dfrac{F}{A} \\;\\Rightarrow\\; [\\text{Pa}] = \\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}',
            ],
        },
    };

    // ======================================================================
    // 數值格式化工具
    // ======================================================================
    /** 將數值整理成不含浮點殘留雜訊的字串（盡量以一般小數顯示）。 */
    function formatCleanNumber(val) {
        if (!Number.isFinite(val)) return String(val);
        if (val === 0) return '0';
        const rounded = Number(val.toPrecision(10));
        if (rounded === 0) return '0';
        const abs = Math.abs(rounded);
        if (abs >= 1e-9 && abs < 1e12) {
            const parts = rounded.toExponential(9).split('e');
            let digits = parts[0].replace(/\.?0+$/, '');
            const exp = parseInt(parts[1], 10);
            const neg = digits.startsWith('-');
            if (neg) digits = digits.slice(1);
            const dotIdx = digits.indexOf('.');
            const intPart = dotIdx === -1 ? digits : digits.slice(0, dotIdx);
            const fracPart = dotIdx === -1 ? '' : digits.slice(dotIdx + 1);
            const all = intPart + fracPart;
            const shift = intPart.length + exp;
            let out;
            if (shift <= 0) {
                out = '0.' + '0'.repeat(-shift) + all;
            } else if (shift >= all.length) {
                out = all + '0'.repeat(shift - all.length);
            } else {
                out = all.slice(0, shift) + '.' + all.slice(shift);
            }
            if (out.includes('.')) out = out.replace(/\.?0+$/, '');
            return (neg ? '-' : '') + out;
        }
        return String(rounded);
    }

    /** 回傳標準科學記號拆解 { a, n }，滿足 1 ≤ |a| < 10。 */
    function toSciParts(val) {
        if (!Number.isFinite(val) || val === 0) return { a: 0, n: 0 };
        const str = val.toExponential(9);
        const parts = str.split('e');
        const a = Number(parts[0].replace(/\.?0+$/, ''));
        const n = parseInt(parts[1], 10);
        return { a, n };
    }

    function toSciTex(val) {
        const { a, n } = toSciParts(val);
        if (n === 0) return formatCleanNumber(a);
        return `${formatCleanNumber(a)} \\times 10^{${n}}`;
    }

    /** 依題目數值決定清楚的顯示格式（太小或太大改用科學記號）。 */
    function smartTex(val) {
        const abs = Math.abs(val);
        if (abs !== 0 && (abs < 0.001 || abs >= 100000)) {
            return toSciTex(val);
        }
        return formatCleanNumber(val);
    }

    // ======================================================================
    // PRNG 與選項組裝
    // ======================================================================
    function pick(arr, rng) {
        return arr[Math.floor(rng() * arr.length)];
    }

    function shuffle(arr, rng) {
        const out = arr.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = out[i];
            out[i] = out[j];
            out[j] = tmp;
        }
        return out;
    }

    /**
     * 將正確答案與候選干擾項去重後組成 4 選 1 並洗牌。
     * @param {string} correctTex
     * @param {Array<{tex: string, feedback: string}>} distractorPairs
     * @param {function} rng
     */
    function buildMcqChoices(correctTex, distractorPairs, rng) {
        const used = new Set([correctTex]);
        const items = [{ tex: correctTex, feedback: '', isRight: true }];

        for (const d of distractorPairs) {
            if (items.length >= 4) break;
            if (!d || typeof d.tex !== 'string' || !d.tex.trim()) continue;
            if (d.tex.includes('NaN') || d.tex.includes('undefined') || d.tex.includes('Infinity')) continue;
            if (used.has(d.tex)) continue;
            used.add(d.tex);
            items.push({
                tex: d.tex,
                feedback: d.feedback || '再對照一次下方換算步驟。',
                isRight: false,
            });
        }

        // 安全備援：萬一去重後不足 4 個，補齊互異選項
        let fallbackIdx = 1;
        while (items.length < 4) {
            const fbTex = `10^{${fallbackIdx * 3}}`;
            fallbackIdx++;
            if (used.has(fbTex)) continue;
            used.add(fbTex);
            items.push({
                tex: fbTex,
                feedback: '這個數值和目標單位的倍率不符，再看一次下方步驟。',
                isRight: false,
            });
        }

        const shuffled = shuffle(items, rng);
        const correctIndex = shuffled.findIndex(x => x.isRight);
        return {
            choices: shuffled.map(x => x.tex),
            choiceFeedback: shuffled.map(x => x.feedback),
            correctIndex,
        };
    }

    // ======================================================================
    // 判分函式
    // ======================================================================
    function gradeChoice(question, chosenIndex) {
        if (!question || !Array.isArray(question.choices)) {
            return { correct: false, message: '題目資料不完整。' };
        }
        if (chosenIndex === question.correctIndex) {
            return { correct: true, message: '' };
        }
        const msg = (Array.isArray(question.choiceFeedback) && question.choiceFeedback[chosenIndex])
            ? question.choiceFeedback[chosenIndex]
            : '再對照下方詳解檢查一次。';
        return { correct: false, message: msg };
    }

    // ======================================================================
    // 題庫 ①：SI 詞頭換算
    // ======================================================================
    const PREFIX_QUANTITIES = [
        { base: 'm',  baseTex: '\\text{m}',  label: '長度', keys: ['n', 'mu', 'm', 'c', '', 'k'] },
        { base: 'g',  baseTex: '\\text{g}',  label: '質量', keys: ['m', '', 'k'] },
        { base: 's',  baseTex: '\\text{s}',  label: '時間', keys: ['n', 'mu', 'm', ''] },
        { base: 'A',  baseTex: '\\text{A}',  label: '電流', keys: ['mu', 'm', ''] },
        { base: 'Ω',  baseTex: '\\Omega',    label: '電阻', keys: ['', 'k', 'M'] },
        { base: 'J',  baseTex: '\\text{J}',  label: '能量', keys: ['m', '', 'k', 'M'] },
        { base: 'Hz', baseTex: '\\text{Hz}', label: '頻率', keys: ['', 'k', 'M', 'G'] },
        { base: 'W',  baseTex: '\\text{W}',  label: '功率', keys: ['m', '', 'k', 'M'] },
    ];

    const PREFIX_VALUES = [1.2, 1.5, 2.4, 2.5, 3.6, 4.5, 5, 6.5, 8, 12, 25, 45, 120, 250, 450, 500, 650, 750];

    function genPrefixQuestion(rng, seq) {
        const q = pick(PREFIX_QUANTITIES, rng);
        let fromK, toK, dp;
        for (let guard = 0; guard < 30; guard++) {
            fromK = pick(q.keys, rng);
            toK = pick(q.keys, rng);
            dp = PREFIX_MAP[fromK].exp - PREFIX_MAP[toK].exp;
            if (fromK !== toK && Math.abs(dp) >= 1 && Math.abs(dp) <= 9) break;
        }
        const pf = PREFIX_MAP[fromK];
        const pt = PREFIX_MAP[toK];
        const val = pick(PREFIX_VALUES, rng);
        const answer = val * Math.pow(10, dp);
        const fromUnit = pf.sym + q.base;
        const toUnit = pt.sym + q.base;
        const fromTex = pf.tex + q.baseTex;
        const toTex = pt.tex + q.baseTex;

        const ansTex = smartTex(answer);
        const dirWord = dp > 0 ? '大單位換成小單位，數值會變大' : '小單位換成大單位，數值會變小';
        const fmtWithUnit = v => `${smartTex(v)}\\,${toTex}`;

        const distractors = [
            {
                tex: fmtWithUnit(val * Math.pow(10, -dp)),
                feedback: `乘除方向搞反囉：${dirWord}（應該乘以 10^${dp}，不是 10^${-dp}）。`,
            },
            {
                tex: fmtWithUnit(val * Math.pow(10, dp + 1)),
                feedback: `小數點多移了 1 位（大了 10 倍），再檢查一次 ${fromUnit} 與 ${toUnit} 的指數差。`,
            },
            {
                tex: fmtWithUnit(val * Math.pow(10, dp - 1)),
                feedback: `小數點少移了 1 位（小了 10 倍），再檢查一次 ${fromUnit} 與 ${toUnit} 的指數差。`,
            },
            {
                tex: fmtWithUnit(val * Math.pow(10, dp + 2)),
                feedback: '指數多算了 2，建議先寫出各自對應的 10 的次方再相減。',
            },
            {
                tex: fmtWithUnit(val * Math.pow(10, dp - 2)),
                feedback: '指數少算了 2，建議先寫出各自對應的 10 的次方再相減。',
            },
            {
                tex: fmtWithUnit(val * Math.pow(10, dp + 3)),
                feedback: '差了 10³ 倍，再確認一次兩個詞頭的倍率。',
            },
        ];

        const mcq = buildMcqChoices(fmtWithUnit(answer), distractors, rng);

        return Object.assign({
            id: `prefix-${seq}-${fromUnit}-${toUnit}-${val}`,
            category: 'prefix',
            categoryLabel: CATEGORY_LABEL.prefix,
            type: 'mcq',
            prompt: `將下列${q.label}換算成 ${toUnit}：`,
            promptTex: `${formatCleanNumber(val)}\\,${fromTex} = \\;?`,
            answerDisplayTex: `${ansTex}\\,${toTex}`,
            hint: `${fromUnit} 是 10^${pf.exp} ${q.base}，${toUnit} 是 10^${pt.exp} ${q.base}；指數差為 ${pf.exp} − (${pt.exp}) = ${dp}，所以乘以 10^${dp}。`,
            stepsTex: [
                `${fromTex} = 10^{${pf.exp}}\\,${q.baseTex}，\\quad ${toTex} = 10^{${pt.exp}}\\,${q.baseTex}`,
                `${formatCleanNumber(val)}\\,${fromTex} = ${formatCleanNumber(val)} \\times 10^{${pf.exp} - (${pt.exp})}\\,${toTex} = ${formatCleanNumber(val)} \\times 10^{${dp}}\\,${toTex}`,
                `= ${ansTex}\\,${toTex}`,
            ],
        }, mcq);
    }

    // ======================================================================
    // 題庫 ②：科學記號轉換
    // ======================================================================
    const SCI_MANTISSAS = [1.25, 1.5, 2.05, 2.4, 3.2, 3.5, 4.2, 4.8, 5.6, 6.08, 7.5, 8.4, 9.1];
    const TO_SCI_EXPS = [-5, -4, -3, -2, 3, 4, 5, 6];
    const TO_PLAIN_EXPS = [-4, -3, -2, -1, 2, 3, 4, 5];

    function genSciNotQuestion(rng, seq) {
        const isToSci = rng() < 0.5;
        const a = pick(SCI_MANTISSAS, rng);

        if (isToSci) {
            const n = pick(TO_SCI_EXPS, rng);
            const answer = Number((a * Math.pow(10, n)).toPrecision(10));
            const plainStr = formatCleanNumber(answer);
            const aStr = formatCleanNumber(a);
            const a10Str = formatCleanNumber(Number((a * 10).toPrecision(10)));
            const dirHint = n > 0 ? `往左移 ${n} 位，所以 n = ${n}` : `往右移 ${-n} 位，所以 n = ${n}`;

            const correctTex = `${aStr} \\times 10^{${n}}`;
            const distractors = [
                {
                    tex: `${aStr} \\times 10^{${-n}}`,
                    feedback: '次方的正負號相反：小於 1 的數次方是負的，大於 10 的數次方是正的。',
                },
                {
                    tex: `${a10Str} \\times 10^{${n - 1}}`,
                    feedback: '數值相等，但標準科學記號的前數須滿足 1 ≤ a < 10。',
                },
                {
                    tex: `${aStr} \\times 10^{${n + 1}}`,
                    feedback: '前數對了，次方多算了 1，再數一次小數點移動了幾位。',
                },
                {
                    tex: `${aStr} \\times 10^{${n - 1}}`,
                    feedback: '前數對了，次方少算了 1，再數一次小數點移動了幾位。',
                },
            ];
            const mcq = buildMcqChoices(correctTex, distractors, rng);

            return Object.assign({
                id: `scinot-tosci-${seq}-${a}-${n}`,
                category: 'scinot',
                categoryLabel: CATEGORY_LABEL.scinot,
                type: 'mcq',
                prompt: '把下列數字寫成標準科學記號（1 ≤ a < 10）：',
                promptTex: `${plainStr} = \\;?`,
                answerDisplayTex: correctTex,
                hint: `把小數點移動到第一個非零數字後面，得到 a = ${aStr}；再數小數點移了幾位（大於 10 為正、小於 1 為負）。`,
                stepsTex: [
                    `\\text{取 } 1 \\le a < 10 \\Rightarrow a = ${aStr}`,
                    `\\text{小數點${dirHint}}`,
                    `${plainStr} = ${correctTex}`,
                ],
            }, mcq);
        }

        const n = pick(TO_PLAIN_EXPS, rng);
        const answer = Number((a * Math.pow(10, n)).toPrecision(10));
        const aStr = formatCleanNumber(a);
        const plainStr = formatCleanNumber(answer);
        const dirText = n > 0 ? `往右移 ${n} 位` : `往左移 ${-n} 位`;

        const negVal = Number((a * Math.pow(10, -n)).toPrecision(10));
        const negStr = (Math.abs(negVal) >= 1e-6 && Math.abs(negVal) < 1e7)
            ? formatCleanNumber(negVal)
            : formatCleanNumber(Number((answer * 100).toPrecision(10)));

        const distractors = [
            {
                tex: formatCleanNumber(Number((answer * 10).toPrecision(10))),
                feedback: '小數點多往右移了 1 位（大了 10 倍）。',
            },
            {
                tex: formatCleanNumber(Number((answer / 10).toPrecision(10))),
                feedback: '小數點少移了 1 位（小了 10 倍）。',
            },
            {
                tex: negStr,
                feedback: n > 0
                    ? '指數是正的，小數點要往右移，數字會變大。'
                    : '指數是負的，小數點要往左移，數字會變小。',
            },
            {
                tex: formatCleanNumber(Number((answer * 100).toPrecision(10))),
                feedback: '小數點多移了 2 位，再數一次位數。',
            },
        ];
        const mcq = buildMcqChoices(plainStr, distractors, rng);

        return Object.assign({
            id: `scinot-toplain-${seq}-${a}-${n}`,
            category: 'scinot',
            categoryLabel: CATEGORY_LABEL.scinot,
            type: 'mcq',
            prompt: '把下列科學記號展開成一般數：',
            promptTex: `${aStr} \\times 10^{${n}} = \\;?`,
            answerDisplayTex: plainStr,
            hint: `指數是 ${n}，代表把 ${aStr} 的小數點${dirText}，空位補 0。`,
            stepsTex: [
                `\\text{指數為 } ${n}\\text{，將 } ${aStr} \\text{ 的小數點${dirText}}`,
                `${aStr} \\times 10^{${n}} = ${plainStr}`,
            ],
        }, mcq);
    }

    // ======================================================================
    // 題庫 ③：複合單位換算
    // ======================================================================
    const COMPOUND_TEMPLATES = [
        // km/h -> m/s
        {
            id: 'kmh-to-ms',
            values: [18, 36, 45, 54, 72, 90, 108, 144],
            build(v) {
                const ans = v / 3.6;
                const u = '\\text{m/s}';
                return {
                    prompt: '將速度換算成 m/s：',
                    promptTex: `${v}\\,\\text{km/h} = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${formatCleanNumber(v * 3.6)}\\,${u}`, feedback: '乘除方向相反：m/s 的數字一定比 km/h 小，應該是除以 3.6。' },
                        { tex: `${formatCleanNumber(ans * 10)}\\,${u}`, feedback: '小數點差了 1 位：km/h 換 m/s 是除以 3.6。' },
                        { tex: `${formatCleanNumber(v / 6)}\\,${u}`, feedback: '1 h = 3600 s，1 km = 1000 m，比值是 3.6 而不是 6。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 km = 1000 m，1 h = 3600 s，所以 km/h 換 m/s 要除以 3.6。',
                    stepsTex: [
                        `1\\,\\text{km/h} = \\frac{1000\\,\\text{m}}{3600\\,\\text{s}} = \\frac{1}{3.6}\\,\\text{m/s}`,
                        `${v}\\,\\text{km/h} = \\frac{${v}}{3.6}\\,\\text{m/s} = ${formatCleanNumber(ans)}\\,\\text{m/s}`,
                    ],
                };
            },
        },
        // m/s -> km/h
        {
            id: 'ms-to-kmh',
            values: [5, 10, 12, 15, 20, 25, 30],
            build(v) {
                const ans = v * 3.6;
                const u = '\\text{km/h}';
                return {
                    prompt: '將速度換算成 km/h：',
                    promptTex: `${v}\\,\\text{m/s} = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${formatCleanNumber(v / 3.6)}\\,${u}`, feedback: '乘除方向相反：km/h 的數字一定比 m/s 大，應該是乘以 3.6。' },
                        { tex: `${formatCleanNumber(v * 36)}\\,${u}`, feedback: '小數點多往右移了 1 位，應該乘以 3.6 不是 36。' },
                        { tex: `${formatCleanNumber(v * 6)}\\,${u}`, feedback: '1 m/s = 3.6 km/h，不是 6 km/h。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 m/s = 3.6 km/h，所以 m/s 換 km/h 要乘以 3.6。',
                    stepsTex: [
                        `1\\,\\text{m/s} = \\frac{10^{-3}\\,\\text{km}}{(1/3600)\\,\\text{h}} = 3.6\\,\\text{km/h}`,
                        `${v}\\,\\text{m/s} = ${v} \\times 3.6\\,\\text{km/h} = ${formatCleanNumber(ans)}\\,\\text{km/h}`,
                    ],
                };
            },
        },
        // cm² -> m²
        {
            id: 'cm2-to-m2',
            values: [20, 50, 120, 250, 450, 800, 1500, 2500],
            build(v) {
                const ans = v * 1e-4;
                const u = '\\text{m}^2';
                return {
                    prompt: '將面積換算成 m²：',
                    promptTex: `${v}\\,\\text{cm}^2 = \\;?`,
                    correctTex: `${smartTex(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1e-2)}\\,${u}`, feedback: '面積要平方！100² = 10⁴，所以 cm² 換 m² 要除以 10⁴（不是 100）。' },
                        { tex: `${smartTex(v * 1e-3)}\\,${u}`, feedback: '面積倍率是 10⁻⁴，不是 10⁻³。' },
                        { tex: `${smartTex(v * 1e4)}\\,${u}`, feedback: '乘除方向相反：m² 是大單位，換算後數字會變小（乘以 10⁻⁴）。' },
                    ],
                    answerDisplayTex: `${smartTex(ans)}\\,${u}`,
                    hint: '面積要平方：1 m = 100 cm，所以 1 m² = 10⁴ cm²，即 1 cm² = 10⁻⁴ m²。',
                    stepsTex: [
                        `1\\,\\text{cm} = 10^{-2}\\,\\text{m} \\Rightarrow 1\\,\\text{cm}^2 = (10^{-2}\\,\\text{m})^2 = 10^{-4}\\,\\text{m}^2`,
                        `${v}\\,\\text{cm}^2 = ${v} \\times 10^{-4}\\,\\text{m}^2 = ${smartTex(ans)}\\,\\text{m}^2`,
                    ],
                };
            },
        },
        // m² -> cm²
        {
            id: 'm2-to-cm2',
            values: [0.02, 0.05, 0.12, 0.25, 0.6, 1.5, 2.4],
            build(v) {
                const ans = v * 1e4;
                const u = '\\text{cm}^2';
                return {
                    prompt: '將面積換算成 cm²：',
                    promptTex: `${v}\\,\\text{m}^2 = \\;?`,
                    correctTex: `${smartTex(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1e2)}\\,${u}`, feedback: '面積要平方！100² = 10⁴，所以 m² 換 cm² 要乘以 10⁴（不是 100）。' },
                        { tex: `${smartTex(v * 1e3)}\\,${u}`, feedback: '面積倍率是 10⁴，不是 10³。' },
                        { tex: `${smartTex(v * 1e-4)}\\,${u}`, feedback: '乘除方向相反：cm² 是小單位，換算後數字會變大。' },
                    ],
                    answerDisplayTex: `${smartTex(ans)}\\,${u}`,
                    hint: '面積要平方：1 m² = (100 cm)² = 10⁴ cm²。',
                    stepsTex: [
                        `1\\,\\text{m}^2 = (100\\,\\text{cm})^2 = 10^{4}\\,\\text{cm}^2`,
                        `${v}\\,\\text{m}^2 = ${v} \\times 10^{4}\\,\\text{cm}^2 = ${smartTex(ans)}\\,\\text{cm}^2`,
                    ],
                };
            },
        },
        // cm³ -> m³
        {
            id: 'cm3-to-m3',
            values: [20, 50, 250, 500, 1200, 2500, 4000],
            build(v) {
                const ans = v * 1e-6;
                const u = '\\text{m}^3';
                return {
                    prompt: '將體積換算成 m³：',
                    promptTex: `${v}\\,\\text{cm}^3 = \\;?`,
                    correctTex: `${smartTex(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1e-3)}\\,${u}`, feedback: '體積要立方！100³ = 10⁶，所以 cm³ 換 m³ 要乘以 10⁻⁶（不是 10⁻³）。' },
                        { tex: `${smartTex(v * 1e-4)}\\,${u}`, feedback: '10⁻⁴ 是面積 cm² → m² 的倍率，體積要立方所以是 10⁻⁶。' },
                        { tex: `${smartTex(v * 1e-2)}\\,${u}`, feedback: '10⁻² 是長度 cm → m 的倍率，體積要立方所以是 10⁻⁶。' },
                    ],
                    answerDisplayTex: `${smartTex(ans)}\\,${u}`,
                    hint: '體積要立方：1 cm = 10⁻² m，所以 1 cm³ = (10⁻² m)³ = 10⁻⁶ m³。',
                    stepsTex: [
                        `1\\,\\text{cm}^3 = (10^{-2}\\,\\text{m})^3 = 10^{-6}\\,\\text{m}^3`,
                        `${v}\\,\\text{cm}^3 = ${v} \\times 10^{-6}\\,\\text{m}^3 = ${smartTex(ans)}\\,\\text{m}^3`,
                    ],
                };
            },
        },
        // m³ -> cm³
        {
            id: 'm3-to-cm3',
            values: [0.002, 0.005, 0.015, 0.04, 0.25, 1.2],
            build(v) {
                const ans = v * 1e6;
                const u = '\\text{cm}^3';
                return {
                    prompt: '將體積換算成 cm³：',
                    promptTex: `${v}\\,\\text{m}^3 = \\;?`,
                    correctTex: `${smartTex(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1e3)}\\,${u}`, feedback: '體積要立方！100³ = 10⁶，所以 m³ 換 cm³ 要乘以 10⁶（不是 10³）。' },
                        { tex: `${smartTex(v * 1e4)}\\,${u}`, feedback: '10⁴ 是面積 m² → cm² 的倍率，體積要立方所以是 10⁶。' },
                        { tex: `${smartTex(v * 1e2)}\\,${u}`, feedback: '10² 是長度 m → cm 的倍率，體積要立方所以是 10⁶。' },
                    ],
                    answerDisplayTex: `${smartTex(ans)}\\,${u}`,
                    hint: '體積要立方：1 m³ = (100 cm)³ = 10⁶ cm³。',
                    stepsTex: [
                        `1\\,\\text{m}^3 = (100\\,\\text{cm})^3 = 10^{6}\\,\\text{cm}^3`,
                        `${v}\\,\\text{m}^3 = ${v} \\times 10^{6}\\,\\text{cm}^3 = ${smartTex(ans)}\\,\\text{cm}^3`,
                    ],
                };
            },
        },
        // L -> m³
        {
            id: 'L-to-m3',
            values: [0.5, 1.5, 2.5, 5, 12, 25, 50, 200],
            build(v) {
                const ans = v * 1e-3;
                const u = '\\text{m}^3';
                return {
                    prompt: '將容積換算成 m³：',
                    promptTex: `${v}\\,\\text{L} = \\;?`,
                    correctTex: `${smartTex(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1e3)}\\,${u}`, feedback: '乘除方向相反：1 m³ 有 1000 L，所以 L 換 m³ 要除以 1000。' },
                        { tex: `${smartTex(v * 1e-2)}\\,${u}`, feedback: '1 L = 10⁻³ m³，小數點少移了 1 位。' },
                        { tex: `${smartTex(v * 1e-6)}\\,${u}`, feedback: '10⁻⁶ 是 cm³ → m³ 的倍率，L 換 m³ 是 10⁻³。' },
                    ],
                    answerDisplayTex: `${smartTex(ans)}\\,${u}`,
                    hint: '1000 L = 1 m³，所以 1 L = 10⁻³ m³。',
                    stepsTex: [
                        `1\\,\\text{L} = 1000\\,\\text{cm}^3 = 10^{-3}\\,\\text{m}^3`,
                        `${v}\\,\\text{L} = ${v} \\times 10^{-3}\\,\\text{m}^3 = ${smartTex(ans)}\\,\\text{m}^3`,
                    ],
                };
            },
        },
        // m³ -> L
        {
            id: 'm3-to-L',
            values: [0.02, 0.05, 0.25, 0.4, 1.2, 2.5, 3.6],
            build(v) {
                const ans = v * 1000;
                const u = '\\text{L}';
                return {
                    prompt: '將體積換算成 L（公升）：',
                    promptTex: `${v}\\,\\text{m}^3 = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v / 1000)}\\,${u}`, feedback: '乘除方向相反：1 m³ = 1000 L，要乘以 1000。' },
                        { tex: `${formatCleanNumber(v * 100)}\\,${u}`, feedback: '1 m³ = 1000 L，少乘了 10。' },
                        { tex: `${smartTex(v * 1e6)}\\,${u}`, feedback: '10⁶ 是 m³ → cm³（mL）的倍率，換成 L 是 10³。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 m³ = 1000 L。',
                    stepsTex: [
                        `1\\,\\text{m}^3 = 10^{3}\\,\\text{L}`,
                        `${v}\\,\\text{m}^3 = ${v} \\times 1000\\,\\text{L} = ${formatCleanNumber(ans)}\\,\\text{L}`,
                    ],
                };
            },
        },
        // g/cm³ -> kg/m³
        {
            id: 'gcm3-to-kgm3',
            values: [0.8, 0.9, 1.0, 1.2, 2.7, 7.8, 8.9, 11.3, 13.6],
            build(v) {
                const ans = v * 1000;
                const u = '\\text{kg/m}^3';
                return {
                    prompt: '將密度換算成 SI 單位 kg/m³：',
                    promptTex: `${formatCleanNumber(v)}\\,\\text{g/cm}^3 = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v / 1000)}\\,${u}`, feedback: '乘除方向相反：1 g/cm³ = 1000 kg/m³，應該是乘以 1000。' },
                        { tex: `${formatCleanNumber(v * 100)}\\,${u}`, feedback: '倍率是 1000 不是 100（可記住水 1.0 g/cm³ = 1000 kg/m³）。' },
                        { tex: `${smartTex(v * 1e6)}\\,${u}`, feedback: '分子 g→kg 還有一個 10⁻³，抵消後是 10³ 不是 10⁶。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 g/cm³ = 1000 kg/m³（例如水的密度 1.0 g/cm³ = 1000 kg/m³）。',
                    stepsTex: [
                        `1\\,\\text{g/cm}^3 = \\frac{10^{-3}\\,\\text{kg}}{10^{-6}\\,\\text{m}^3} = 10^{3}\\,\\text{kg/m}^3`,
                        `${formatCleanNumber(v)}\\,\\text{g/cm}^3 = ${formatCleanNumber(v)} \\times 1000 = ${formatCleanNumber(ans)}\\,\\text{kg/m}^3`,
                    ],
                };
            },
        },
        // kg/m³ -> g/cm³
        {
            id: 'kgm3-to-gcm3',
            values: [600, 800, 900, 1000, 1200, 2700, 7800, 8900, 13600],
            build(v) {
                const ans = v / 1000;
                const u = '\\text{g/cm}^3';
                return {
                    prompt: '將密度換算成 g/cm³：',
                    promptTex: `${v}\\,\\text{kg/m}^3 = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${smartTex(v * 1000)}\\,${u}`, feedback: '乘除方向相反：1000 kg/m³ = 1 g/cm³，要除以 1000。' },
                        { tex: `${formatCleanNumber(v / 100)}\\,${u}`, feedback: '倍率是 1000 不是 100。' },
                        { tex: `${formatCleanNumber(v / 10)}\\,${u}`, feedback: '倍率是 1000（可記住水 1000 kg/m³ = 1.0 g/cm³）。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1000 kg/m³ = 1 g/cm³，所以要除以 1000。',
                    stepsTex: [
                        `1\\,\\text{kg/m}^3 = 10^{-3}\\,\\text{g/cm}^3`,
                        `${v}\\,\\text{kg/m}^3 = \\frac{${v}}{1000} = ${formatCleanNumber(ans)}\\,\\text{g/cm}^3`,
                    ],
                };
            },
        },
        // kW·h -> MJ
        {
            id: 'kwh-to-mj',
            values: [0.5, 1, 2, 2.5, 5, 10, 15],
            build(v) {
                const ans = v * 3.6;
                const u = '\\text{MJ}';
                return {
                    prompt: '將電能（度）換算成 MJ：',
                    promptTex: `${v}\\,\\text{kW}\\!\\cdot\\!\\text{h} = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${formatCleanNumber(Number((v / 3.6).toPrecision(3)))}\\,${u}`, feedback: '乘除方向相反：1 kW·h = 3.6 MJ，要乘以 3.6。' },
                        { tex: `${formatCleanNumber(v * 36)}\\,${u}`, feedback: '小數點多往右移了 1 位：1 kW·h = 3.6 MJ。' },
                        { tex: `${formatCleanNumber(v * 3600)}\\,${u}`, feedback: '忘記把 kJ 換成 MJ 了，3600 kJ = 3.6 MJ。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 kW = 1000 J/s，1 h = 3600 s，所以 1 kW·h = 3.6 × 10⁶ J = 3.6 MJ。',
                    stepsTex: [
                        `1\\,\\text{kW}\\!\\cdot\\!\\text{h} = 1000\\,\\text{W} \\times 3600\\,\\text{s} = 3.6 \\times 10^{6}\\,\\text{J} = 3.6\\,\\text{MJ}`,
                        `${v}\\,\\text{kW}\\!\\cdot\\!\\text{h} = ${v} \\times 3.6\\,\\text{MJ} = ${formatCleanNumber(ans)}\\,\\text{MJ}`,
                    ],
                };
            },
        },
        // MJ -> kW·h
        {
            id: 'mj-to-kwh',
            values: [1.8, 3.6, 7.2, 10.8, 18, 36],
            build(v) {
                const ans = v / 3.6;
                const u = '\\text{kW}\\!\\cdot\\!\\text{h}';
                return {
                    prompt: '將能量換算成 kW·h（度）：',
                    promptTex: `${v}\\,\\text{MJ} = \\;?`,
                    correctTex: `${formatCleanNumber(ans)}\\,${u}`,
                    distractors: [
                        { tex: `${formatCleanNumber(v * 3.6)}\\,${u}`, feedback: '乘除方向相反：1 kW·h = 3.6 MJ，所以 MJ 換 kW·h 要除以 3.6。' },
                        { tex: `${formatCleanNumber(ans * 10)}\\,${u}`, feedback: '小數點差了 1 位：除以 3.6 不是 0.36。' },
                        { tex: `${formatCleanNumber(v)}\\,${u}`, feedback: '1 kW·h 不等於 1 MJ，而是 3.6 MJ。' },
                    ],
                    answerDisplayTex: `${formatCleanNumber(ans)}\\,${u}`,
                    hint: '1 kW·h = 3.6 MJ，所以 MJ 換 kW·h 要除以 3.6。',
                    stepsTex: [
                        `1\\,\\text{kW}\\!\\cdot\\!\\text{h} = 3.6\\,\\text{MJ}`,
                        `${v}\\,\\text{MJ} = \\frac{${v}}{3.6} = ${formatCleanNumber(ans)}\\,${u}`,
                    ],
                };
            },
        },
    ];

    function genCompoundQuestion(rng, seq) {
        const tpl = pick(COMPOUND_TEMPLATES, rng);
        const val = pick(tpl.values, rng);
        const built = tpl.build(val);
        const mcq = buildMcqChoices(built.correctTex, built.distractors, rng);
        return Object.assign({
            id: `compound-${seq}-${tpl.id}-${val}`,
            category: 'compound',
            categoryLabel: CATEGORY_LABEL.compound,
            type: 'mcq',
            prompt: built.prompt,
            promptTex: built.promptTex,
            answerDisplayTex: built.answerDisplayTex,
            hint: built.hint,
            stepsTex: built.stepsTex,
        }, mcq);
    }

    // ======================================================================
    // 題庫 ④：量綱與因次檢查（MCQ，16 題）
    // ======================================================================
    const DIMENSION_BANK = [
        {
            id: 'dim-N',
            prompt: '力的單位牛頓（N）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{N} = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-1}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}'],
            hint: '用 F = ma，質量單位 kg 乘加速度單位 m·s⁻²。',
            stepsTex: ['F = ma \\Rightarrow [\\text{N}] = \\text{kg} \\cdot (\\text{m}\\cdot\\text{s}^{-2}) = \\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}'],
        },
        {
            id: 'dim-J',
            prompt: '能量與功的單位焦耳（J）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{J} = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-1}'],
            hint: '用 W = Fs，把 N 再乘一個 m。',
            stepsTex: ['W = Fs \\Rightarrow [\\text{J}] = \\text{N}\\cdot\\text{m} = (\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2})\\cdot\\text{m} = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}'],
        },
        {
            id: 'dim-W',
            prompt: '功率的單位瓦特（W）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{W} = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}',
            wrongs: ['\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-3}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-1}'],
            hint: '用 P = W/t，把 J 再除以 s。',
            stepsTex: ['P = \\frac{W}{t} \\Rightarrow [\\text{W}] = \\text{J}\\cdot\\text{s}^{-1} = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}'],
        },
        {
            id: 'dim-Pa',
            prompt: '壓強的單位帕斯卡（Pa）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{Pa} = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{-2}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-1}'],
            hint: '用 p = F/A，把 N 除以 m²。',
            stepsTex: ['p = \\frac{F}{A} \\Rightarrow [\\text{Pa}] = \\frac{\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}}{\\text{m}^2} = \\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}'],
        },
        {
            id: 'dim-C',
            prompt: '電量的單位庫侖（C）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{C} = \\;?',
            correct: '\\text{A}\\cdot\\text{s}',
            wrongs: ['\\text{A}\\cdot\\text{s}^{-1}', '\\text{V}\\cdot\\text{s}', '\\text{J}\\cdot\\text{s}^{-1}'],
            hint: '電流的定義是 I = Q/t，所以 Q = It。',
            stepsTex: ['Q = It \\Rightarrow [\\text{C}] = \\text{A}\\cdot\\text{s}'],
        },
        {
            id: 'dim-V',
            prompt: '電壓的單位伏特（V）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{V} = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-1}',
            wrongs: ['\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}\\cdot\\text{A}^{-1}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}', '\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}\\cdot\\text{A}^{-1}'],
            hint: '用 V = P/I，把瓦特除以安培。',
            stepsTex: ['V = \\frac{P}{I} \\Rightarrow [\\text{V}] = \\frac{\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}}{\\text{A}} = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-1}'],
        },
        {
            id: 'dim-Ohm',
            prompt: '電阻的單位歐姆（Ω）用 SI 基本單位表示是：',
            promptTex: '1\\,\\Omega = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-1}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}\\cdot\\text{A}^{-2}', '\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-2}'],
            hint: '用 R = P/I²，把瓦特除以 A²。',
            stepsTex: ['R = \\frac{P}{I^2} \\Rightarrow [\\Omega] = \\frac{\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}}{\\text{A}^{2}} = \\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-3}\\cdot\\text{A}^{-2}'],
        },
        {
            id: 'dim-p',
            prompt: '動量 p = mv 的 SI 單位是：',
            promptTex: '[p] = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-1}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-1}', '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-1}'],
            hint: '質量 kg 乘速度 m·s⁻¹。',
            stepsTex: ['p = mv \\Rightarrow [p] = \\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-1}'],
        },
        {
            id: 'dim-Hz',
            prompt: '頻率的單位赫茲（Hz）用 SI 基本單位表示是：',
            promptTex: '1\\,\\text{Hz} = \\;?',
            correct: '\\text{s}^{-1}',
            wrongs: ['\\text{s}', '\\text{m}\\cdot\\text{s}^{-1}', '\\text{s}^{-2}'],
            hint: '頻率 f = 1/T，是週期的倒數。',
            stepsTex: ['f = \\frac{1}{T} \\Rightarrow [\\text{Hz}] = \\text{s}^{-1}'],
        },
        {
            id: 'dim-k',
            prompt: '彈簧常數 k = F/x 的 SI 基本單位是：',
            promptTex: '[k] = \\;?',
            correct: '\\text{kg}\\cdot\\text{s}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{s}^{-1}'],
            hint: '把牛頓 N 除以公尺 m，m 會約掉。',
            stepsTex: ['k = \\frac{F}{x} \\Rightarrow [k] = \\frac{\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}}{\\text{m}} = \\text{kg}\\cdot\\text{s}^{-2}'],
        },
        {
            id: 'dim-pendulum',
            prompt: '單擺週期公式中，哪一個組合的單位是秒（s）？',
            promptTex: '\\text{哪個式子與週期 } T \\text{ 同因次？}',
            correct: '2\\pi\\sqrt{\\frac{L}{g}}',
            wrongs: ['2\\pi\\sqrt{\\frac{g}{L}}', '2\\pi\\frac{L}{g}', '2\\pi\\sqrt{Lg}'],
            hint: 'L 的單位是 m，g 的單位是 m·s⁻²，先算 L/g 的單位。',
            stepsTex: [
                '\\left[\\frac{L}{g}\\right] = \\frac{\\text{m}}{\\text{m}\\cdot\\text{s}^{-2}} = \\text{s}^{2}',
                '\\left[\\sqrt{\\frac{L}{g}}\\right] = \\text{s}',
            ],
        },
        {
            id: 'dim-centripetal',
            prompt: '向心力公式中，哪一個組合的單位是牛頓（N）？',
            promptTex: '\\text{哪個式子與力 } F \\text{ 同因次？}',
            correct: '\\frac{mv^{2}}{r}',
            wrongs: ['\\frac{mv}{r}', '\\frac{mv^{2}}{r^{2}}', 'mv^{2}r'],
            hint: '向心加速度 a = v²/r 的單位應為 m·s⁻²。',
            stepsTex: [
                '\\left[\\frac{v^2}{r}\\right] = \\frac{\\text{m}^2\\cdot\\text{s}^{-2}}{\\text{m}} = \\text{m}\\cdot\\text{s}^{-2}',
                '\\left[\\frac{mv^2}{r}\\right] = \\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2} = \\text{N}',
            ],
        },
        {
            id: 'dim-pressure-formula',
            prompt: '用因次檢查液體壓強公式 p = ρgh，右邊化簡後的單位是什麼？',
            promptTex: '[\\rho g h] = \\;?',
            correct: '\\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2}',
            wrongs: ['\\text{kg}\\cdot\\text{m}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{2}\\cdot\\text{s}^{-2}', '\\text{kg}\\cdot\\text{m}^{-2}\\cdot\\text{s}^{-2}'],
            hint: 'ρ 是 kg·m⁻³，g 是 m·s⁻²，h 是 m，直接把指數相加。',
            stepsTex: ['[\\rho g h] = (\\text{kg}\\cdot\\text{m}^{-3})(\\text{m}\\cdot\\text{s}^{-2})(\\text{m}) = \\text{kg}\\cdot\\text{m}^{-1}\\cdot\\text{s}^{-2} = \\text{Pa}'],
        },
        {
            id: 'dim-ke',
            prompt: '下列哪一個組合與動能 Eₖ 的單位相同？',
            promptTex: '\\text{哪個式子與能量 } E_k \\text{ 同因次？}',
            correct: '\\tfrac{1}{2}mv^{2}',
            wrongs: ['\\tfrac{1}{2}mv', 'mv^{2}t', '\\frac{mv^{2}}{t}'],
            hint: '能量是 kg·m²·s⁻²，速度要平方才有 m²·s⁻²。',
            stepsTex: ['\\left[\\tfrac{1}{2}mv^2\\right] = \\text{kg}\\cdot(\\text{m}\\cdot\\text{s}^{-1})^2 = \\text{kg}\\cdot\\text{m}^2\\cdot\\text{s}^{-2} = \\text{J}'],
        },
        {
            id: 'dim-suvat',
            prompt: '在位移公式 x = v₀t + ½at² 中，at² 的單位是什麼？',
            promptTex: '[a t^{2}] = \\;?',
            correct: '\\text{m}',
            wrongs: ['\\text{m}\\cdot\\text{s}^{-1}', '\\text{m}\\cdot\\text{s}', '\\text{m}^{2}'],
            hint: '同一條公式相加的每一項單位都要一樣。',
            stepsTex: ['[at^2] = (\\text{m}\\cdot\\text{s}^{-2})(\\text{s}^2) = \\text{m}'],
        },
        {
            id: 'dim-epower',
            prompt: '電功率公式 P = I²R 中，I²R 的單位等價於下列哪一項？',
            promptTex: '[I^{2} R] = \\;?',
            correct: '\\text{J}\\cdot\\text{s}^{-1}',
            wrongs: ['\\text{J}\\cdot\\text{s}', '\\text{J}\\cdot\\text{C}^{-1}', '\\text{C}\\cdot\\text{s}^{-1}'],
            hint: '電功率 P 就是每秒消耗的能量。',
            stepsTex: ['[I^2 R] = [P] = \\text{W} = \\text{J}\\cdot\\text{s}^{-1}'],
        },
    ];

    function genDimensionQuestion(rng, seq, fixedIndex) {
        const item = fixedIndex != null
            ? DIMENSION_BANK[fixedIndex % DIMENSION_BANK.length]
            : pick(DIMENSION_BANK, rng);
        const distractors = item.wrongs.map(w => ({
            tex: w,
            feedback: '試著用基本定義把每個量拆回 kg、m、s、A 再比一次。',
        }));
        const mcq = buildMcqChoices(item.correct, distractors, rng);
        return Object.assign({
            id: `${item.id}-${seq}`,
            category: 'dimension',
            categoryLabel: CATEGORY_LABEL.dimension,
            type: 'mcq',
            prompt: item.prompt,
            promptTex: item.promptTex,
            answerDisplayTex: item.correct,
            hint: item.hint,
            stepsTex: item.stepsTex,
        }, mcq);
    }

    // ======================================================================
    // 回合產生器
    // ======================================================================
    function generateQuestion(category, rng, seq) {
        rng = rng || Math.random;
        switch (category) {
            case 'prefix':    return genPrefixQuestion(rng, seq);
            case 'scinot':    return genSciNotQuestion(rng, seq);
            case 'compound':  return genCompoundQuestion(rng, seq);
            case 'dimension': return genDimensionQuestion(rng, seq);
            default:          return genPrefixQuestion(rng, seq);
        }
    }

    function generateRound(mode, count, rng) {
        rng = rng || Math.random;
        const n = Math.max(1, count || 10);
        const catPlan = [];

        if (mode === 'mixed' || !CATEGORIES.includes(mode)) {
            const baseOrder = shuffle(CATEGORIES, rng);
            for (let i = 0; i < n; i++) catPlan.push(baseOrder[i % baseOrder.length]);
            const mixedOrder = shuffle(catPlan, rng);
            catPlan.length = 0;
            for (const c of mixedOrder) catPlan.push(c);
        } else {
            for (let i = 0; i < n; i++) catPlan.push(mode);
        }

        const questions = [];
        const seen = new Set();
        let dimCursor = Math.floor(rng() * DIMENSION_BANK.length);

        for (let i = 0; i < catPlan.length; i++) {
            const cat = catPlan[i];
            let q = null;
            if (cat === 'dimension') {
                q = genDimensionQuestion(rng, i, dimCursor++);
            } else {
                for (let attempt = 0; attempt < 25; attempt++) {
                    const cand = generateQuestion(cat, rng, i);
                    const sig = cand.category + '|' + cand.promptTex;
                    if (!seen.has(sig)) {
                        seen.add(sig);
                        q = cand;
                        break;
                    }
                    q = cand;
                }
            }
            questions.push(q);
        }
        return questions;
    }

    return {
        PREFIXES,
        CATEGORIES,
        CATEGORY_LABEL,
        REVIEW_TOPICS,
        DIMENSION_BANK,
        formatCleanNumber,
        toSciParts,
        toSciTex,
        buildMcqChoices,
        gradeChoice,
        generateQuestion,
        generateRound,
    };
})();

if (typeof window !== 'undefined') {
    window.SIUnitsKit = SIUnitsKit;
}
