/**
 * VectorsKit — 物理練習室 02：向量運算與力的分解（純物理／題庫與判分核心）
 *
 * 使用者：phypractice/vectors.html（透過 vectors-app.js 呼叫）
 *         .github/scripts/headless/verify/verify-vectors.js
 *
 * 無任何 DOM 依賴，Node 可直接以 new Function 載入驗證。
 */
var VectorsKit = (function () {
    'use strict';

    // ======================================================================
    // 常數與類別定義
    // ======================================================================
    const CATEGORIES = ['components', 'resultant', 'methods', 'special_angles'];

    const CATEGORY_LABEL = {
        components:     '直角分量分解',
        resultant:      '合力大小與方向',
        methods:        '圖形法與正交法',
        special_angles: '常見特殊角速算',
    };

    const SPECIAL_ANGLES = {
        0: {
            deg: 0, sin: 0, cos: 1, tan: 0,
            sinTex: '0', cosTex: '1', tanTex: '0',
        },
        30: {
            deg: 30, sin: 0.5, cos: Math.sqrt(3) / 2, tan: 1 / Math.sqrt(3),
            sinTex: '\\dfrac{1}{2}', cosTex: '\\dfrac{\\sqrt{3}}{2}', tanTex: '\\dfrac{\\sqrt{3}}{3}',
        },
        37: {
            deg: 37, sin: 0.6, cos: 0.8, tan: 0.75,
            sinTex: '\\dfrac{3}{5}', cosTex: '\\dfrac{4}{5}', tanTex: '\\dfrac{3}{4}',
        },
        45: {
            deg: 45, sin: Math.SQRT1_2, cos: Math.SQRT1_2, tan: 1,
            sinTex: '\\dfrac{\\sqrt{2}}{2}', cosTex: '\\dfrac{\\sqrt{2}}{2}', tanTex: '1',
        },
        53: {
            deg: 53, sin: 0.8, cos: 0.6, tan: 4 / 3,
            sinTex: '\\dfrac{4}{5}', cosTex: '\\dfrac{3}{5}', tanTex: '\\dfrac{4}{3}',
        },
        60: {
            deg: 60, sin: Math.sqrt(3) / 2, cos: 0.5, tan: Math.sqrt(3),
            sinTex: '\\dfrac{\\sqrt{3}}{2}', cosTex: '\\dfrac{1}{2}', tanTex: '\\sqrt{3}',
        },
        90: {
            deg: 90, sin: 1, cos: 0, tan: Infinity,
            sinTex: '1', cosTex: '0', tanTex: '\\text{無定義}',
        },
    };

    const REVIEW_TOPICS = {
        components: {
            num: '01',
            title: '直角分量分解',
            summary: '水平／鉛直分量與象限正負、斜面重力分解。',
            desc: '把一個力拆成彼此垂直的兩個分量時，先看題目給的夾角是「對著哪一條軸」：夾角鄰邊乘 cos、對邊乘 sin，再依所在象限補上正負號。斜面上的重力固定鉛直向下，沿斜面下滑分力與垂直斜面正壓力同樣由夾角決定。',
            equations: [
                '\\text{與 } x \\text{ 軸夾 } \\theta:\\; F_x = F\\cos\\theta,\\; F_y = F\\sin\\theta',
                '\\text{與 } y \\text{ 軸夾 } \\theta:\\; |F_x| = F\\sin\\theta,\\; |F_y| = F\\cos\\theta',
                '\\text{斜面重力分解}:\\; F_{\\parallel} = mg\\sin\\theta,\\; F_{\\perp} = mg\\cos\\theta',
            ],
        },
        resultant: {
            num: '02',
            title: '合力大小與方向',
            summary: '兩垂直力合成、同線力與 120° 等大特例。',
            desc: '兩個向量合成時不能直接把大小相加，必須同時考慮夾角。彼此垂直時套用畢氏定理求大小，並用分量比值找方向角；同向直接相加、反向相減取絕對值；兩個等大且夾角為 120° 的力，合力大小恰好等於其中一個力。',
            equations: [
                '\\vec{F}_1 \\perp \\vec{F}_2:\\; R = \\sqrt{F_x^2 + F_y^2},\\; \\tan\\theta = \\dfrac{|F_y|}{|F_x|}',
                '\\text{同向}:\\; R = F_1 + F_2,\\quad \\text{反向}:\\; R = |F_1 - F_2|',
                'F_1 = F_2 = F,\\; \\theta = 120^\\circ \\;\\Rightarrow\\; R = F',
            ],
        },
        methods: {
            num: '03',
            title: '圖形法與正交法',
            summary: '三角形法／平行四邊形法判讀與多力正交求和。',
            desc: '圖形法用頭尾相接（三角形法）或共起點對角線（平行四邊形法）快速看出向量加減的方向。遇到兩個以上的力時，先用正交法各自拆出 x、y 分量，分別代數相加求出淨分量，最後再合成為總合力。',
            equations: [
                '\\vec{R} = \\vec{A} + \\vec{B},\\quad \\vec{A} - \\vec{B} = \\vec{A} + (-\\vec{B})',
                'R_x = \\sum F_{ix},\\quad R_y = \\sum F_{iy}',
                'R = \\sqrt{R_x^2 + R_y^2}',
            ],
        },
        special_angles: {
            num: '04',
            title: '常見特殊角速算',
            summary: '30°、37°、45°、53°、60° 精確比與反推原力。',
            desc: '熟記 30°、45°、60° 的根號比值以及 37°、53° 的 3-4-5 比例，可以一眼完成分量換算。當題目只給單一分量與夾角要反推原本的力時，務必用除法還原，不要誤乘三角函數值。',
            equations: [
                '37^\\circ:\\; \\sin = \\dfrac{3}{5},\\; \\cos = \\dfrac{4}{5},\\; \\tan = \\dfrac{3}{4}',
                '30^\\circ:\\; 1 : \\sqrt{3} : 2,\\quad 45^\\circ:\\; 1 : 1 : \\sqrt{2}',
                '\\text{已知 } F_x \\text{ 與與 } x \\text{ 軸夾角 } \\theta:\\; F = \\dfrac{|F_x|}{\\cos\\theta}',
            ],
        },
    };

    // ======================================================================
    // 工具函式
    // ======================================================================
    function pick(arr, rng) {
        return arr[Math.floor(rng() * arr.length)];
    }

    function shuffle(arr, rng) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = a[i];
            a[i] = a[j];
            a[j] = tmp;
        }
        return a;
    }

    function roundClean(val, digits) {
        const d = digits === undefined ? 2 : digits;
        const p = Math.pow(10, d);
        const r = Math.round(val * p) / p;
        return Object.is(r, -0) ? 0 : r;
    }

    function fmtNum(val) {
        const r = roundClean(val, 2);
        return String(r);
    }

    /** 將係數與根號 k（如 10, 3 → 10\sqrt{3}）轉為 LaTeX 字串 */
    function fmtRadical(coeff, radicand) {
        const c = roundClean(coeff, 2);
        if (c === 0) return '0';
        if (radicand === 1) return String(c);
        if (c === 1) return `\\sqrt{${radicand}}`;
        if (c === -1) return `-\\sqrt{${radicand}}`;
        return `${c}\\sqrt{${radicand}}`;
    }

    function fmtForceRadical(coeff, radicand) {
        return `${fmtRadical(coeff, radicand)}\\,\\text{N}`;
    }

    function fmtForce(val) {
        return `${fmtNum(val)}\\,\\text{N}`;
    }

    function fmtSignedForce(val) {
        const r = roundClean(val, 2);
        return `${r}\\,\\text{N}`;
    }

    /**
     * 從候選清單 { tex, feedback, correct } 中組出 4 個嚴格互異的選項並洗牌
     */
    function buildChoices(correctItem, distractors, rng) {
        const seen = new Set([correctItem.tex]);
        const list = [{ tex: correctItem.tex, feedback: correctItem.feedback, correct: true }];

        for (const d of distractors) {
            if (list.length >= 4) break;
            if (!d || typeof d.tex !== 'string' || seen.has(d.tex)) continue;
            if (d.tex.includes('NaN') || d.tex.includes('undefined') || d.tex.includes('Infinity')) continue;
            seen.add(d.tex);
            list.push({ tex: d.tex, feedback: d.feedback || '再檢查一次三角函數與正負號。', correct: false });
        }

        const shuffled = shuffle(list, rng);
        const correctIndex = shuffled.findIndex(item => item.correct);
        return {
            choices: shuffled.map(item => item.tex),
            choiceFeedback: shuffled.map(item => item.feedback),
            correctIndex,
            answerDisplayTex: correctItem.tex,
        };
    }

    // ======================================================================
    // 沙盒純計算（供複習頁互動沙盒使用，單一真相）
    // ======================================================================
    function formatComponentExact(F, trigKey, angleDeg) {
        const sp = SPECIAL_ANGLES[angleDeg];
        if (!sp) {
            const val = trigKey === 'sin' ? F * Math.sin(angleDeg * Math.PI / 180) : F * Math.cos(angleDeg * Math.PI / 180);
            return fmtNum(val);
        }
        if (angleDeg === 0 || angleDeg === 90) {
            return String(F * sp[trigKey]);
        }
        if (angleDeg === 37 || angleDeg === 53) {
            return fmtNum(F * sp[trigKey]);
        }
        if (angleDeg === 30) {
            if (trigKey === 'sin') return fmtNum(F / 2);
            return fmtRadical(F / 2, 3);
        }
        if (angleDeg === 60) {
            if (trigKey === 'cos') return fmtNum(F / 2);
            return fmtRadical(F / 2, 3);
        }
        if (angleDeg === 45) {
            return fmtRadical(F / 2, 2);
        }
        return fmtNum(F * sp[trigKey]);
    }

    function computeSandbox(F, deg, mode) {
        const safeF = Number.isFinite(F) ? F : 20;
        const safeDeg = Number.isFinite(deg) ? Math.max(0, Math.min(90, deg)) : 37;
        const rad = safeDeg * Math.PI / 180;
        const sp = SPECIAL_ANGLES[safeDeg] || null;
        const sinVal = sp ? sp.sin : Math.sin(rad);
        const cosVal = sp ? sp.cos : Math.cos(rad);

        if (mode === 'incline') {
            const fPar = roundClean(safeF * sinVal, 2);
            const fPerp = roundClean(safeF * cosVal, 2);
            const parExact = formatComponentExact(safeF, 'sin', safeDeg);
            const perpExact = formatComponentExact(safeF, 'cos', safeDeg);
            const sinPart = sp ? sp.sinTex : `\\sin ${safeDeg}^\\circ`;
            const cosPart = sp ? sp.cosTex : `\\cos ${safeDeg}^\\circ`;
            return {
                mode: 'incline',
                F: safeF,
                deg: safeDeg,
                Fx: fPar,
                Fy: fPerp,
                isSpecial: !!sp,
                fxTex: sp
                    ? `F_{\\parallel} = ${safeF} \\times ${sinPart} = ${parExact}\\,\\text{N}`
                    : `F_{\\parallel} = ${safeF}\\sin ${safeDeg}^\\circ \\approx ${fmtNum(fPar)}\\,\\text{N}`,
                fyTex: sp
                    ? `F_{\\perp} = ${safeF} \\times ${cosPart} = ${perpExact}\\,\\text{N}`
                    : `F_{\\perp} = ${safeF}\\cos ${safeDeg}^\\circ \\approx ${fmtNum(fPerp)}\\,\\text{N}`,
                angleTex: `\\theta = ${safeDeg}^\\circ`,
            };
        }

        const Fx = roundClean(safeF * cosVal, 2);
        const Fy = roundClean(safeF * sinVal, 2);
        const fxExact = formatComponentExact(safeF, 'cos', safeDeg);
        const fyExact = formatComponentExact(safeF, 'sin', safeDeg);
        const cosPart = sp ? sp.cosTex : `\\cos ${safeDeg}^\\circ`;
        const sinPart = sp ? sp.sinTex : `\\sin ${safeDeg}^\\circ`;
        return {
            mode: 'axis',
            F: safeF,
            deg: safeDeg,
            Fx,
            Fy,
            isSpecial: !!sp,
            fxTex: sp
                ? `F_x = ${safeF} \\times ${cosPart} = ${fxExact}\\,\\text{N}`
                : `F_x = ${safeF}\\cos ${safeDeg}^\\circ \\approx ${fmtNum(Fx)}\\,\\text{N}`,
            fyTex: sp
                ? `F_y = ${safeF} \\times ${sinPart} = ${fyExact}\\,\\text{N}`
                : `F_y = ${safeF}\\sin ${safeDeg}^\\circ \\approx ${fmtNum(Fy)}\\,\\text{N}`,
            angleTex: `\\theta = ${safeDeg}^\\circ`,
        };
    }

    // ======================================================================
    // 類別 1：直角分量分解（components）
    // ======================================================================
    function genCompAxis(rng, seq) {
        const use3753 = rng() < 0.55;
        const fromYAxis = rng() < 0.35;
        const askComp = rng() < 0.5 ? 'x' : 'y';
        const quadPool = [1, 1, 2, 3, 4];
        const quad = pick(quadPool, rng);

        let F, theta, absFx, absFy, fxTexAbs, fyTexAbs, cosRef, sinRef;
        if (use3753) {
            theta = pick([37, 53], rng);
            const scale = pick([2, 3, 4, 5, 6, 8, 10], rng);
            F = 5 * scale;
            const c = SPECIAL_ANGLES[theta].cos;
            const s = SPECIAL_ANGLES[theta].sin;
            if (!fromYAxis) {
                absFx = roundClean(F * c, 2);
                absFy = roundClean(F * s, 2);
                fxTexAbs = fmtNum(absFx);
                fyTexAbs = fmtNum(absFy);
                cosRef = SPECIAL_ANGLES[theta].cosTex;
                sinRef = SPECIAL_ANGLES[theta].sinTex;
            } else {
                absFx = roundClean(F * s, 2);
                absFy = roundClean(F * c, 2);
                fxTexAbs = fmtNum(absFx);
                fyTexAbs = fmtNum(absFy);
                cosRef = SPECIAL_ANGLES[theta].sinTex;
                sinRef = SPECIAL_ANGLES[theta].cosTex;
            }
        } else {
            theta = pick([30, 45, 60], rng);
            const half = pick([5, 6, 8, 10, 12, 15, 20], rng);
            F = 2 * half;
            const sp = SPECIAL_ANGLES[theta];
            const makeRad = (trig) => {
                if (theta === 30) return trig === 'sin' ? { num: half, tex: fmtNum(half) } : { num: roundClean(half * Math.sqrt(3), 2), tex: fmtRadical(half, 3) };
                if (theta === 60) return trig === 'cos' ? { num: half, tex: fmtNum(half) } : { num: roundClean(half * Math.sqrt(3), 2), tex: fmtRadical(half, 3) };
                return { num: roundClean(half * Math.SQRT2, 2), tex: fmtRadical(half, 2) };
            };
            const rX = fromYAxis ? makeRad('sin') : makeRad('cos');
            const rY = fromYAxis ? makeRad('cos') : makeRad('sin');
            absFx = rX.num;
            absFy = rY.num;
            fxTexAbs = rX.tex;
            fyTexAbs = rY.tex;
            cosRef = fromYAxis ? sp.sinTex : sp.cosTex;
            sinRef = fromYAxis ? sp.cosTex : sp.sinTex;
        }

        const signX = (quad === 1 || quad === 4) ? 1 : -1;
        const signY = (quad === 1 || quad === 2) ? 1 : -1;
        const fxSigned = roundClean(signX * absFx, 2);
        const fySigned = roundClean(signY * absFy, 2);

        const targetSign = askComp === 'x' ? signX : signY;
        const targetAbsTex = askComp === 'x' ? fxTexAbs : fyTexAbs;
        const otherAbsTex = askComp === 'x' ? fyTexAbs : fxTexAbs;
        const targetTex = `${targetSign < 0 ? '-' : ''}${targetAbsTex}\\,\\text{N}`;
        const flippedSignTex = `${targetSign < 0 ? '' : '-'}${targetAbsTex}\\,\\text{N}`;
        const swappedTex = `${targetSign < 0 ? '-' : ''}${otherAbsTex}\\,\\text{N}`;
        const swappedFlipTex = `${targetSign < 0 ? '' : '-'}${otherAbsTex}\\,\\text{N}`;
        const rawHalfTex = `${targetSign < 0 ? '-' : ''}${fmtNum(roundClean(F / 2, 2))}\\,\\text{N}`;
        const rawFTex = `${fmtForce(F)}`;
        const rawZeroTex = `0\\,\\text{N}`;

        const axisName = fromYAxis ? 'y 軸' : 'x 軸';
        const quadDesc = quad === 1 ? '第一象限' : quad === 2 ? '第二象限' : quad === 3 ? '第三象限' : '第四象限';
        const prompt = `如圖，一力 F = ${F} N 指向${quadDesc}，與最近的 ${axisName}夾角為 ${theta}°，求其 ${askComp === 'x' ? 'x 分量 Fx' : 'y 分量 Fy'}（含正負號）。`;

        const compFn = askComp === 'x'
            ? (fromYAxis ? `\\sin ${theta}^\\circ` : `\\cos ${theta}^\\circ`)
            : (fromYAxis ? `\\cos ${theta}^\\circ` : `\\sin ${theta}^\\circ`);
        const trigVal = askComp === 'x' ? cosRef : sinRef;

        // 計算向量與 x 軸正方向的標準數學角度（度）
        let angleFromPosX;
        if (quad === 1) angleFromPosX = fromYAxis ? 90 - theta : theta;
        else if (quad === 2) angleFromPosX = fromYAxis ? 90 + theta : 180 - theta;
        else if (quad === 3) angleFromPosX = fromYAxis ? 270 - theta : 180 + theta;
        else angleFromPosX = fromYAxis ? 270 + theta : 360 - theta;

        const rad = angleFromPosX * Math.PI / 180;
        const vecX = roundClean(F * Math.cos(rad), 2);
        const vecY = roundClean(F * Math.sin(rad), 2);

        const distractors = [
            {
                tex: swappedTex,
                feedback: `這是 sin 與 cos 對調的結果。${theta}° 夾的是 ${axisName}，求 ${askComp === 'x' ? 'F_x' : 'F_y'} 應乘上 ${compFn.replace(/\\/, '')}。`,
            },
            {
                tex: flippedSignTex,
                feedback: `數值大小對了，但方向正負號寫反了。第${quad === 1 ? '一' : quad === 2 ? '二' : quad === 3 ? '三' : '四'}象限的 ${askComp === 'x' ? 'x' : 'y'} 分量為${targetSign < 0 ? '負' : '正'}。`,
            },
            {
                tex: swappedFlipTex,
                feedback: `同時發生 sin/cos 對調與正負號誤判，先從圖上確認象限正負，再看夾角鄰邊與對邊。`,
            },
            {
                tex: rawHalfTex,
                feedback: `只有夾角對邊為 30°（或鄰邊為 60°）時分量才會是原力的一半。`,
            },
            {
                tex: rawFTex,
                feedback: `只有力完全平行於 ${askComp} 軸時分量才會等於原力大小 ${F} N。`,
            },
            {
                tex: rawZeroTex,
                feedback: `這個力並非垂直於 ${askComp} 軸，因此 ${askComp} 分量不為 0。`,
            },
        ];

        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！${askComp === 'x' ? 'Fx' : 'Fy'} 的大小與象限正負號都完全正確。` },
            distractors,
            rng
        );

        return {
            id: `comp-axis-${seq}`,
            type: 'mcq',
            category: 'components',
            categoryLabel: CATEGORY_LABEL.components,
            prompt,
            promptTex: `F = ${F}\\,\\text{N},\\quad \\theta = ${theta}^\\circ \\;(\\text{與 } ${fromYAxis ? 'y' : 'x'} \\text{ 軸夾角})`,
            diagram: {
                kind: 'single_axis',
                F,
                vx: vecX,
                vy: vecY,
                theta,
                refAxis: fromYAxis ? 'y' : 'x',
                quad,
                angleFromPosX,
                label: `F = ${F} N`,
                fxLabel: `Fx = ${signX < 0 ? '-' : ''}${fxTexAbs.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`,
                fyLabel: `Fy = ${signY < 0 ? '-' : ''}${fyTexAbs.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`,
            },
            ...mcq,
            hint: `先判斷「第${quad === 1 ? '一' : quad === 2 ? '二' : quad === 3 ? '三' : '四'}象限」下 ${askComp === 'x' ? 'Fx' : 'Fy'} 是正還是負，再看 ${theta}° 夾的是 ${axisName}，鄰邊用 cos、對邊用 sin。`,
            stepsTex: [
                `\\text{${quadDesc}：}\\; ${askComp === 'x' ? 'F_x' : 'F_y'} ${targetSign < 0 ? '< 0' : '> 0'}`,
                `${askComp === 'x' ? 'F_x' : 'F_y'} = ${targetSign < 0 ? '-' : ''}F${compFn} = ${targetSign < 0 ? '-' : ''}${F} \\times ${trigVal} = ${targetTex}`,
            ],
        };
    }

    function genCompIncline(rng, seq) {
        const use3753 = rng() < 0.6;
        const askParallel = rng() < 0.5;
        let theta, W, fParTex, fPerpTex, sinTex, cosTex;

        if (use3753) {
            theta = pick([37, 53], rng);
            const scale = pick([2, 4, 5, 6, 8, 10, 12], rng);
            W = 5 * scale;
            const sp = SPECIAL_ANGLES[theta];
            fParTex = fmtNum(roundClean(W * sp.sin, 2));
            fPerpTex = fmtNum(roundClean(W * sp.cos, 2));
            sinTex = sp.sinTex;
            cosTex = sp.cosTex;
        } else {
            theta = pick([30, 45, 60], rng);
            const half = pick([5, 10, 15, 20, 25], rng);
            W = 2 * half;
            const sp = SPECIAL_ANGLES[theta];
            sinTex = sp.sinTex;
            cosTex = sp.cosTex;
            if (theta === 30) {
                fParTex = fmtNum(half);
                fPerpTex = fmtRadical(half, 3);
            } else if (theta === 60) {
                fParTex = fmtRadical(half, 3);
                fPerpTex = fmtNum(half);
            } else {
                fParTex = fmtRadical(half, 2);
                fPerpTex = fmtRadical(half, 2);
            }
        }

        const targetAbs = askParallel ? fParTex : fPerpTex;
        const otherAbs = askParallel ? fPerpTex : fParTex;
        const targetTex = `${targetAbs}\\,\\text{N}`;
        const swappedTex = `${otherAbs}\\,\\text{N}`;
        const fullWTex = `${W}\\,\\text{N}`;
        const halfWTex = `${fmtNum(roundClean(W / 2, 2))}\\,\\text{N}`;
        const rad3Tex = `${fmtRadical(roundClean(W / 2, 2), 3)}\\,\\text{N}`;
        const zeroTex = `0\\,\\text{N}`;

        const prompt = askParallel
            ? `一物體重力 W = ${W} N 置於傾角 ${theta}° 的斜面上，求重力沿斜面向下的分力 F∥ 大小。`
            : `一物體重力 W = ${W} N 置於傾角 ${theta}° 的斜面上，求重力垂直斜面的分力 F⊥ 大小。`;

        const fnName = askParallel ? 'sin' : 'cos';
        const fnTex = askParallel ? `\\sin ${theta}^\\circ` : `\\cos ${theta}^\\circ`;
        const valTex = askParallel ? sinTex : cosTex;

        const distractors = [
            {
                tex: swappedTex,
                feedback: `這是把斜面平行與垂直分力對調了：平行斜面用 mg sin θ，垂直斜面用 mg cos θ。`,
            },
            {
                tex: fullWTex,
                feedback: `W = ${W} N 是重力總大小，只有垂直於地面時才不必分解。`,
            },
            {
                tex: halfWTex,
                feedback: `只有在 30°（平行分力）或 60°（垂直分力）時才是 W 的一半，請對照 ${fnName} ${theta}°。`,
            },
            {
                tex: rad3Tex,
                feedback: `那是 30°/60° 的 √3/2 倍結果，這題的傾角是 ${theta}°。`,
            },
            {
                tex: zeroTex,
                feedback: `斜面傾角介於 0° 與 90° 之間，平行與垂直分量都不會是 0。`,
            },
        ];

        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！斜面重力${askParallel ? '平行' : '垂直'}分力為 mg ${fnName} θ。` },
            distractors,
            rng
        );

        const parDisp = fParTex.replace(/\\sqrt\{(\d+)\}/g, '√$1');
        const perpDisp = fPerpTex.replace(/\\sqrt\{(\d+)\}/g, '√$1');

        return {
            id: `comp-incline-${seq}`,
            type: 'mcq',
            category: 'components',
            categoryLabel: CATEGORY_LABEL.components,
            prompt,
            promptTex: `W = mg = ${W}\\,\\text{N},\\quad \\theta = ${theta}^\\circ`,
            diagram: {
                kind: 'incline',
                W,
                theta,
                ask: askParallel ? 'par' : 'perp',
                wLabel: `W = ${W} N`,
                parLabel: `F∥ = ${parDisp} N`,
                perpLabel: `F⊥ = ${perpDisp} N`,
            },
            ...mcq,
            hint: `斜面的傾角 ${theta}° 等於重力向量 W 與「垂直斜面法線」之間的夾角，因此平行斜面乘 sin、垂直斜面乘 cos。`,
            stepsTex: [
                `F_{\\${askParallel ? 'parallel' : 'perp'}} = mg${fnTex}`,
                `= ${W} \\times ${valTex} = ${targetTex}`,
            ],
        };
    }

    // ======================================================================
    // 類別 2：合力大小與方向（resultant）
    // ======================================================================
    function genResPerpMag(rng, seq) {
        const useEqual = rng() < 0.25;
        let fx, fy, rNum, rTex, steps;

        if (useEqual) {
            const a = pick([5, 6, 8, 10, 12, 15, 20], rng);
            fx = a;
            fy = a;
            rNum = roundClean(a * Math.SQRT2, 2);
            rTex = fmtForceRadical(a, 2);
            steps = [
                `R = \\sqrt{${fx}^2 + ${fy}^2} = \\sqrt{2 \\times ${a}^2} = ${rTex}`,
            ];
        } else {
            const triple = pick([
                [3, 4, 5], [6, 8, 10], [9, 12, 15], [12, 16, 20],
                [5, 12, 13], [10, 24, 26], [8, 15, 17],
            ], rng);
            const flip = rng() < 0.5;
            fx = flip ? triple[1] : triple[0];
            fy = flip ? triple[0] : triple[1];
            rNum = triple[2];
            rTex = fmtForce(rNum);
            steps = [
                `R = \\sqrt{F_x^2 + F_y^2} = \\sqrt{${fx}^2 + ${fy}^2} = \\sqrt{${fx * fx + fy * fy}} = ${rTex}`,
            ];
        }

        const sumTex = fmtForce(fx + fy);
        const diffTex = fmtForce(Math.abs(fx - fy));
        const noSqrtTex = fmtForce(fx * fx + fy * fy);
        const avgTex = fmtForce(roundClean((fx + fy) / 2, 1));
        const altRadTex = fmtForceRadical(fx, 3);

        const distractors = [
            { tex: sumTex, feedback: `兩力互相垂直時不能直接相加；${fx + fy} N 是「同向」時的合力。` },
            { tex: diffTex, feedback: `相減取絕對值只適用於「反向」兩力；互相垂直請用畢氏定理。` },
            { tex: noSqrtTex, feedback: `算完 Fx² + Fy² 後忘記開根號了！` },
            { tex: avgTex, feedback: `合力不是兩力大小相加除以 2，垂直兩力要用畢氏定理計算。` },
            { tex: altRadTex, feedback: `等大且垂直的兩力合成倍率是 √2，不是 √3。` },
        ];

        const mcq = buildChoices(
            { tex: rTex, feedback: `正確！互相垂直的兩力由畢氏定理合成為對角線。` },
            distractors,
            rng
        );

        return {
            id: `res-perp-mag-${seq}`,
            type: 'mcq',
            category: 'resultant',
            categoryLabel: CATEGORY_LABEL.resultant,
            prompt: `兩個互相垂直的力分別為 Fx = ${fx} N（向右）與 Fy = ${fy} N（向上），求合力大小 R。`,
            promptTex: `F_x = ${fx}\\,\\text{N},\\quad F_y = ${fy}\\,\\text{N},\\quad \\phi = 90^\\circ`,
            diagram: {
                kind: 'two_vectors',
                v1: { x: fx, y: 0, label: `Fx = ${fx} N`, color: 'x' },
                v2: { x: 0, y: fy, label: `Fy = ${fy} N`, color: 'y' },
                resultantLabel: `R = ${rTex.replace(/\\sqrt\{(\d+)\}/g, '√$1').replace(/\\,\\text\{N\}/g, ' N')}`,
                angleBetween: 90,
                isRect: true,
            },
            ...mcq,
            hint: `兩力夾角 90°，合力就是長方形的對角線，用畢氏定理 R = √(Fx² + Fy²)。`,
            stepsTex: steps,
        };
    }

    function genResPerpDir(rng, seq) {
        const cases = [
            { fx: 40, fy: 30, fxTex: '40', fyTex: '30', deg: 37, tanTex: '\\dfrac{3}{4}' },
            { fx: 30, fy: 40, fxTex: '30', fyTex: '40', deg: 53, tanTex: '\\dfrac{4}{3}' },
            { fx: 20, fy: 20, fxTex: '20', fyTex: '20', deg: 45, tanTex: '1' },
            { fx: roundClean(10 * Math.sqrt(3), 2), fy: 10, fxTex: '10\\sqrt{3}', fyTex: '10', deg: 30, tanTex: '\\dfrac{1}{\\sqrt{3}}' },
            { fx: 10, fy: roundClean(10 * Math.sqrt(3), 2), fxTex: '10', fyTex: '10\\sqrt{3}', deg: 60, tanTex: '\\sqrt{3}' },
            { fx: 16, fy: 12, fxTex: '16', fyTex: '12', deg: 37, tanTex: '\\dfrac{3}{4}' },
            { fx: 12, fy: 16, fxTex: '12', fyTex: '16', deg: 53, tanTex: '\\dfrac{4}{3}' },
        ];
        const c = pick(cases, rng);
        const compDeg = 90 - c.deg;
        const pool = [30, 37, 45, 53, 60].filter(d => d !== c.deg);

        const distractors = [
            {
                tex: `${compDeg}^\\circ`,
                feedback: `這是合力與「y 軸」的夾角。題目問的是與 +x 軸的夾角，要用 tan θ = Fy / Fx。`,
            },
            ...pool.filter(d => d !== compDeg).map(d => ({
                tex: `${d}^\\circ`,
                feedback: `對照 tan θ = Fy / Fx，${d}° 的正切值與這題的分量比不符。`,
            })),
        ];

        const mcq = buildChoices(
            { tex: `${c.deg}^\\circ`, feedback: `正確！由 tan θ = Fy / Fx = ${c.fyTex} / ${c.fxTex} 可得 θ = ${c.deg}°。` },
            distractors,
            rng
        );

        return {
            id: `res-perp-dir-${seq}`,
            type: 'mcq',
            category: 'resultant',
            categoryLabel: CATEGORY_LABEL.resultant,
            prompt: `一力具有水平分量 Fx = ${c.fxTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N（向右）與鉛直分量 Fy = ${c.fyTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N（向上），求合力與 +x 軸的夾角 θ。`,
            promptTex: `F_x = ${c.fxTex}\\,\\text{N},\\quad F_y = ${c.fyTex}\\,\\text{N}`,
            diagram: {
                kind: 'two_vectors',
                v1: { x: c.fx, y: 0, label: `Fx = ${c.fxTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`, color: 'x' },
                v2: { x: 0, y: c.fy, label: `Fy = ${c.fyTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`, color: 'y' },
                resultantLabel: `θ = ${c.deg}°`,
                angleBetween: 90,
                isRect: true,
                showResultantAngle: c.deg,
            },
            ...mcq,
            hint: `利用 tan θ = Fy / Fx 算出比值，再對照特殊角表找出與 +x 軸的夾角。`,
            stepsTex: [
                `\\tan\\theta = \\dfrac{F_y}{F_x} = \\dfrac{${c.fyTex}}{${c.fxTex}} = ${c.tanTex}`,
                `\\theta = ${c.deg}^\\circ`,
            ],
        };
    }

    function genResSpecialAngle(rng, seq) {
        const sub = pick(['same', 'opp', '120'], rng);
        if (sub === '120') {
            const F = pick([10, 12, 15, 20, 25, 30, 40], rng);
            const mcq = buildChoices(
                { tex: fmtForce(F), feedback: `正確！兩個等大且夾角 120° 的力，合力大小恰好等於其中一個力。` },
                [
                    { tex: fmtForce(2 * F), feedback: `${2 * F} N 是兩力同向（夾角 0°）時的合力，夾角 120° 會小很多。` },
                    { tex: `0\\,\\text{N}`, feedback: `只有兩力等大且反向（夾角 180°）時合力才是 0。` },
                    { tex: fmtForceRadical(F, 2), feedback: `F√2 是等大兩力夾角 90° 的合力；夾角 120° 時兩力較為抵銷。` },
                    { tex: fmtForceRadical(F, 3), feedback: `F√3 是等大兩力夾角 60° 的合力；夾角 120° 時合力等於 F。` },
                ],
                rng
            );
            const rad120 = 120 * Math.PI / 180;
            return {
                id: `res-special-120-${seq}`,
                type: 'mcq',
                category: 'resultant',
                categoryLabel: CATEGORY_LABEL.resultant,
                prompt: `兩個大小皆為 ${F} N 的力作用於同一點，彼此夾角為 120°，求合力大小 R。`,
                promptTex: `F_1 = F_2 = ${F}\\,\\text{N},\\quad \\phi = 120^\\circ`,
                diagram: {
                    kind: 'two_vectors',
                    v1: { x: F, y: 0, label: `F₁ = ${F} N`, color: 'x' },
                    v2: { x: roundClean(F * Math.cos(rad120), 2), y: roundClean(F * Math.sin(rad120), 2), label: `F₂ = ${F} N`, color: 'y' },
                    resultantLabel: `R = ${F} N`,
                    angleBetween: 120,
                    isRect: false,
                },
                ...mcq,
                hint: `平行四邊形被這條對角線切成兩個正三角形！或用餘弦定理 R² = F² + F² + 2F²cos120°。`,
                stepsTex: [
                    `R = \\sqrt{${F}^2 + ${F}^2 + 2(${F})(${F})\\cos 120^\\circ}`,
                    `= \\sqrt{${F * F} + ${F * F} - ${F * F}} = ${F}\\,\\text{N}`,
                ],
            };
        }

        const f1 = pick([10, 15, 20, 25, 30], rng);
        const f2 = pick([5, 10, 12, 18, 20], rng);
        const same = sub === 'same';
        const ans = same ? f1 + f2 : Math.abs(f1 - f2);
        const wrongOpp = same ? Math.abs(f1 - f2) : f1 + f2;
        const pyth = fmtNum(roundClean(Math.hypot(f1, f2), 1));

        const mcq = buildChoices(
            { tex: fmtForce(ans), feedback: `正確！同線${same ? '同向直接相加' : '反向相減取絕對值'}。` },
            [
                { tex: fmtForce(wrongOpp), feedback: `這是兩力${same ? '反向' : '同向'}時的合力，請再看圖上兩箭頭的方向。` },
                { tex: `${pyth}\\,\\text{N}`, feedback: `畢氏定理只適用於夾角 90° 的垂直兩力，這兩力在同一條線上。` },
                { tex: fmtForce(roundClean((f1 + f2) / 2, 1)), feedback: `同線合力不是取平均值，請直接相加或相減。` },
                { tex: fmtForce(Math.max(f1, f2) + 5), feedback: `請直接將 ${f1} N 與 ${f2} N 依方向相加或相減。` },
            ],
            rng
        );

        return {
            id: `res-collinear-${sub}-${seq}`,
            type: 'mcq',
            category: 'resultant',
            categoryLabel: CATEGORY_LABEL.resultant,
            prompt: `兩力作用於同一水平線上：F₁ = ${f1} N 向右，F₂ = ${f2} N 向${same ? '右' : '左'}，求合力大小 R。`,
            promptTex: `F_1 = ${f1}\\,\\text{N},\\quad F_2 = ${f2}\\,\\text{N},\\quad \\phi = ${same ? '0' : '180'}^\\circ`,
            diagram: {
                kind: 'two_vectors',
                v1: { x: f1, y: 0, label: `F₁ = ${f1} N`, color: 'x' },
                v2: { x: same ? f2 : -f2, y: 0, label: `F₂ = ${f2} N`, color: 'y' },
                resultantLabel: `R = ${ans} N`,
                angleBetween: same ? 0 : 180,
                isCollinear: true,
            },
            ...mcq,
            hint: `兩力在同一直線上，同向時大小相加，反向時大減小取絕對值。`,
            stepsTex: [
                same ? `R = F_1 + F_2 = ${f1} + ${f2} = ${ans}\\,\\text{N}` : `R = |F_1 - F_2| = |${f1} - ${f2}| = ${ans}\\,\\text{N}`,
            ],
        };
    }

    // ======================================================================
    // 類別 3：圖形法與正交法（methods）
    // ======================================================================
    function genMethodsGraphical(rng, seq) {
        const pairs = [
            { ax: 3, ay: 1, bx: 1, by: 3 },
            { ax: 4, ay: 1, bx: -1, by: 2 },
            { ax: 2, ay: 3, bx: 2, by: -1 },
            { ax: 3, ay: 2, bx: -2, by: 2 },
            { ax: 3, ay: -1, bx: 1, by: 3 },
        ];
        const p = pick(pairs, rng);
        const mode = pick(['add', 'subAB', 'subBA'], rng);

        let cx, cy, targetTex, descText;
        if (mode === 'add') {
            cx = p.ax + p.bx; cy = p.ay + p.by;
            targetTex = `\\vec{A} + \\vec{B}`;
            descText = `從 A 的終點接上 B 的起點（或用平行四邊形對角線），起點到終點就是 A + B。`;
        } else if (mode === 'subAB') {
            cx = p.ax - p.bx; cy = p.ay - p.by;
            targetTex = `\\vec{A} - \\vec{B}`;
            descText = `A − B 等於 A 加上反向的 −B，畫在共起點上則是從 B 的終點指向 A 的終點。`;
        } else {
            cx = p.bx - p.ax; cy = p.by - p.ay;
            targetTex = `\\vec{B} - \\vec{A}`;
            descText = `B − A 等於 B 加上反向的 −A，在座標上逐分量相減即可確認。`;
        }

        const allOpts = [
            { tex: `\\vec{A} + \\vec{B}`, feedback: `座標相加為 (${p.ax + p.bx}, ${p.ay + p.by})，與圖中紅色向量 C = (${cx}, ${cy}) 不符。` },
            { tex: `\\vec{A} - \\vec{B}`, feedback: `A − B 的分量為 (${p.ax - p.bx}, ${p.ay - p.by})，方向與 C 不同。` },
            { tex: `\\vec{B} - \\vec{A}`, feedback: `B − A 的分量為 (${p.bx - p.ax}, ${p.by - p.ay})，方向與 C 相反。` },
            { tex: `-\\vec{A} - \\vec{B}`, feedback: `−A − B 的分量為 (${-p.ax - p.bx}, ${-p.ay - p.by})，指向相反方向。` },
        ];

        const correctItem = allOpts.find(o => o.tex === targetTex);
        correctItem.feedback = `正確！${descText}`;
        const distractors = allOpts.filter(o => o.tex !== targetTex);

        const mcq = buildChoices(correctItem, distractors, rng);

        return {
            id: `meth-graph-${mode}-${seq}`,
            type: 'mcq',
            category: 'methods',
            categoryLabel: CATEGORY_LABEL.methods,
            prompt: `座標格上繪有向量 A 與 B（起點皆在原點）。圖中紅色虛線或實線標示的向量 C 等於下列何者？`,
            promptTex: `\\vec{A} = (${p.ax},\\, ${p.ay}),\\quad \\vec{B} = (${p.bx},\\, ${p.by}),\\quad \\vec{C} = (${cx},\\, ${cy})`,
            diagram: {
                kind: 'graphical',
                ax: p.ax, ay: p.ay,
                bx: p.bx, by: p.by,
                cx, cy,
                mode,
            },
            ...mcq,
            hint: `逐分量對照起點到終點的格數：C 的 x 與 y 分量分別由 A、B 的分量相加或相減得到。`,
            stepsTex: [
                mode === 'add'
                    ? `\\vec{A} + \\vec{B} = (${p.ax}+(${p.bx}),\\; ${p.ay}+(${p.by})) = (${cx},\\, ${cy})`
                    : mode === 'subAB'
                        ? `\\vec{A} - \\vec{B} = (${p.ax}-(${p.bx}),\\; ${p.ay}-(${p.by})) = (${cx},\\, ${cy})`
                        : `\\vec{B} - \\vec{A} = (${p.bx}-(${p.ax}),\\; ${p.by}-(${p.ay})) = (${cx},\\, ${cy})`,
            ],
        };
    }

    function genMethodsOrthogonal(rng, seq) {
        // 精心設計的二維多力正交求和，合成結果皆為整數畢氏三元組或單軸整數
        const scenarios = [
            {
                desc: 'F₁ = 10 N（與 +x 軸夾 37°）、F₂ = 5 N（向左）、F₃ = 2 N（向下）',
                forces: [
                    { F: 10, deg: 37, label: 'F₁=10N' },
                    { F: 5, deg: 180, label: 'F₂=5N' },
                    { F: 2, deg: 270, label: 'F₃=2N' },
                ],
                rx: 3, ry: 4, R: 5,
                steps: [
                    '\\sum F_x = 10\\cos 37^\\circ - 5 = 8 - 5 = 3\\,\\text{N}',
                    '\\sum F_y = 10\\sin 37^\\circ - 2 = 6 - 2 = 4\\,\\text{N}',
                    'R = \\sqrt{3^2 + 4^2} = 5\\,\\text{N}',
                ],
            },
            {
                desc: 'F₁ = 20 N（與 +x 軸夾 53°）、F₂ = 6 N（向左）、F₃ = 8 N（向下）',
                forces: [
                    { F: 20, deg: 53, label: 'F₁=20N' },
                    { F: 6, deg: 180, label: 'F₂=6N' },
                    { F: 8, deg: 270, label: 'F₃=8N' },
                ],
                rx: 6, ry: 8, R: 10,
                steps: [
                    '\\sum F_x = 20\\cos 53^\\circ - 6 = 12 - 6 = 6\\,\\text{N}',
                    '\\sum F_y = 20\\sin 53^\\circ - 8 = 16 - 8 = 8\\,\\text{N}',
                    'R = \\sqrt{6^2 + 8^2} = 10\\,\\text{N}',
                ],
            },
            {
                desc: 'F₁ = 25 N（與 +x 軸夾 37°）、F₂ = 8 N（向左）、F₃ = 10 N（向下）',
                forces: [
                    { F: 25, deg: 37, label: 'F₁=25N' },
                    { F: 8, deg: 180, label: 'F₂=8N' },
                    { F: 10, deg: 270, label: 'F₃=10N' },
                ],
                rx: 12, ry: 5, R: 13,
                steps: [
                    '\\sum F_x = 25\\cos 37^\\circ - 8 = 20 - 8 = 12\\,\\text{N}',
                    '\\sum F_y = 25\\sin 37^\\circ - 10 = 15 - 10 = 5\\,\\text{N}',
                    'R = \\sqrt{12^2 + 5^2} = 13\\,\\text{N}',
                ],
            },
            {
                desc: 'F₁ = 15 N（與 +x 軸夾 53°）、F₂ = 3 N（向右）、F₃ = 7 N（向下）',
                forces: [
                    { F: 15, deg: 53, label: 'F₁=15N' },
                    { F: 3, deg: 0, label: 'F₂=3N' },
                    { F: 7, deg: 270, label: 'F₃=7N' },
                ],
                rx: 12, ry: 5, R: 13,
                steps: [
                    '\\sum F_x = 15\\cos 53^\\circ + 3 = 9 + 3 = 12\\,\\text{N}',
                    '\\sum F_y = 15\\sin 53^\\circ - 7 = 12 - 7 = 5\\,\\text{N}',
                    'R = \\sqrt{12^2 + 5^2} = 13\\,\\text{N}',
                ],
            },
            {
                desc: 'F₁ = 10 N（與 +x 軸夾 30°）、F₂ = 5 N（向下）',
                forces: [
                    { F: 10, deg: 30, label: 'F₁=10N' },
                    { F: 5, deg: 270, label: 'F₂=5N' },
                ],
                rx: roundClean(5 * Math.sqrt(3), 2), ry: 0, R: '5\\sqrt{3}', Rnum: roundClean(5 * Math.sqrt(3), 2),
                steps: [
                    '\\sum F_x = 10\\cos 30^\\circ = 5\\sqrt{3}\\,\\text{N}',
                    '\\sum F_y = 10\\sin 30^\\circ - 5 = 5 - 5 = 0\\,\\text{N}',
                    'R = 5\\sqrt{3}\\,\\text{N}',
                ],
            },
            {
                desc: 'F₁ = 20 N（與 +x 軸夾 60°）、F₂ = 10 N（向左）',
                forces: [
                    { F: 20, deg: 60, label: 'F₁=20N' },
                    { F: 10, deg: 180, label: 'F₂=10N' },
                ],
                rx: 0, ry: roundClean(10 * Math.sqrt(3), 2), R: '10\\sqrt{3}', Rnum: roundClean(10 * Math.sqrt(3), 2),
                steps: [
                    '\\sum F_x = 20\\cos 60^\\circ - 10 = 10 - 10 = 0\\,\\text{N}',
                    '\\sum F_y = 20\\sin 60^\\circ = 10\\sqrt{3}\\,\\text{N}',
                    'R = 10\\sqrt{3}\\,\\text{N}',
                ],
            },
        ];

        const s = pick(scenarios, rng);
        const rTex = `${s.R}\\,\\text{N}`;
        const rawSum = s.forces.reduce((acc, f) => acc + f.F, 0);
        const isRad = typeof s.R === 'string';
        const distractors = isRad
            ? [
                { tex: fmtForce(s.forces[0].F - s.forces[1].F), feedback: `不能直接把斜力與軸向力的大小相減，要先分解成 x、y 分量。` },
                { tex: fmtForce(s.forces[0].F + s.forces[1].F), feedback: `這是把兩個力當成同向相加，沒有做正交分解。` },
                { tex: fmtForce(s.forces[0].F / 2), feedback: `另一個垂直於被抵銷軸的分量沒有消失，它會變成淨合力。` },
                { tex: `0\\,\\text{N}`, feedback: `只有一個方向的分量抵銷了，另一軸的分量仍然不為 0。` },
            ]
            : [
                { tex: fmtForce(Math.abs(s.rx) + Math.abs(s.ry)), feedback: `算出淨分量 ΣFx = ${s.rx} N 與 ΣFy = ${s.ry} N 後，要用畢氏定理合成，不能直接相加。` },
                { tex: fmtForce(rawSum), feedback: `各力方向不同，不能把大小直接相加。` },
                { tex: fmtForce(s.R + 2), feedback: `請重新檢查斜力的 cos / sin 分量與正負號。` },
                { tex: fmtForce(Math.max(1, s.R - 3)), feedback: `算出 ΣFx 與 ΣFy 後再代入 R = √(ΣFx² + ΣFy²)。` },
                { tex: fmtForce(s.rx * s.rx + s.ry * s.ry), feedback: `算出 (ΣFx)² + (ΣFy)² 後記得開根號！` },
            ];

        const mcq = buildChoices(
            { tex: rTex, feedback: `正確！先做正交分解各自求和，最後再合成為 R。` },
            distractors,
            rng
        );

        return {
            id: `meth-ortho-${seq}`,
            type: 'mcq',
            category: 'methods',
            categoryLabel: CATEGORY_LABEL.methods,
            prompt: `三力（或兩力）同時作用於原點：${s.desc}。用正交法求總合力大小 R。`,
            promptTex: `R = \\sqrt{(\\sum F_x)^2 + (\\sum F_y)^2}`,
            diagram: {
                kind: 'multi_force',
                forces: s.forces.map(f => {
                    const rad = f.deg * Math.PI / 180;
                    return {
                        x: roundClean(f.F * Math.cos(rad), 2),
                        y: roundClean(f.F * Math.sin(rad), 2),
                        F: f.F,
                        deg: f.deg,
                        label: f.label,
                    };
                }),
                rx: s.rx,
                ry: s.ry,
                rLabel: `R = ${String(s.R).replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`,
            },
            ...mcq,
            hint: `先把有夾角的力拆成 x、y 分量，分別算出 ΣFx 與 ΣFy，最後用畢氏定理求合力。`,
            stepsTex: s.steps,
        };
    }

    // ======================================================================
    // 類別 4：常見特殊角速算（special_angles）
    // ======================================================================
    function genSpecInverse(rng, seq) {
        const cases = [
            { theta: 37, comp: 'x', compVal: 16, F: 20, fn: 'cos', fnTex: '\\cos 37^\\circ', valTex: '\\frac{4}{5}', mulErr: 12.8, swapErr: 26.7 },
            { theta: 37, comp: 'y', compVal: 12, F: 20, fn: 'sin', fnTex: '\\sin 37^\\circ', valTex: '\\frac{3}{5}', mulErr: 7.2, swapErr: 15 },
            { theta: 53, comp: 'x', compVal: 12, F: 20, fn: 'cos', fnTex: '\\cos 53^\\circ', valTex: '\\frac{3}{5}', mulErr: 7.2, swapErr: 15 },
            { theta: 53, comp: 'y', compVal: 24, F: 30, fn: 'sin', fnTex: '\\sin 53^\\circ', valTex: '\\frac{4}{5}', mulErr: 19.2, swapErr: 40 },
            { theta: 30, comp: 'y', compVal: 10, F: 20, fn: 'sin', fnTex: '\\sin 30^\\circ', valTex: '\\frac{1}{2}', mulErr: 5, swapErr: 11.5 },
            { theta: 60, comp: 'x', compVal: 15, F: 30, fn: 'cos', fnTex: '\\cos 60^\\circ', valTex: '\\frac{1}{2}', mulErr: 7.5, swapErr: 17.3 },
            { theta: 45, comp: 'x', compVal: 10, F: 10, isSqrt2: true, fn: 'cos', fnTex: '\\cos 45^\\circ', valTex: '\\frac{\\sqrt{2}}{2}', mulErr: 7.1, swapErr: 20 },
        ];
        const c = pick(cases, rng);
        const targetTex = c.isSqrt2 ? fmtForceRadical(c.F, 2) : fmtForce(c.F);
        const compLabel = c.comp === 'x' ? 'F_x' : 'F_y';

        const distractors = [
            {
                tex: fmtForce(c.mulErr),
                feedback: `反推原力 F 時不能再乘上三角函數，應該要用「除法」還原：F = ${compLabel} / ${c.fn} ${c.theta}°。`,
            },
            {
                tex: fmtForce(c.swapErr),
                feedback: `這是 sin 與 cos 對調後反推的結果，${c.theta}° 是與 +x 軸的夾角，${compLabel} 對應的是 ${c.fn}。`,
            },
            {
                tex: fmtForce(c.compVal),
                feedback: `分量一定小於或等於原力大小，原力不可能只等於 ${c.compVal} N。`,
            },
            {
                tex: fmtForce(c.compVal * 2),
                feedback: `只有當對應的三角函數值為 1/2 時原力才是分量的 2 倍。`,
            },
            {
                tex: fmtForceRadical(c.compVal, 3),
                feedback: `那是 30°/60° 的比例關係，請確認這題的夾角是 ${c.theta}°。`,
            },
        ];

        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！已知單一分量反推原力，務必用除法還原。` },
            distractors,
            rng
        );

        const rad = c.theta * Math.PI / 180;
        const fNumeric = c.isSqrt2 ? roundClean(c.F * Math.SQRT2, 2) : c.F;
        const vx = roundClean(fNumeric * Math.cos(rad), 2);
        const vy = roundClean(fNumeric * Math.sin(rad), 2);

        return {
            id: `spec-inv-${seq}`,
            type: 'mcq',
            category: 'special_angles',
            categoryLabel: CATEGORY_LABEL.special_angles,
            prompt: `一力 F 與 +x 軸夾角為 ${c.theta}°，已知其 ${c.comp} 分量 ${c.comp === 'x' ? 'Fx' : 'Fy'} = ${c.compVal} N，反推原力大小 F。`,
            promptTex: `${compLabel} = ${c.compVal}\\,\\text{N},\\quad \\theta = ${c.theta}^\\circ`,
            diagram: {
                kind: 'single_axis',
                F: fNumeric,
                vx,
                vy,
                theta: c.theta,
                refAxis: 'x',
                quad: 1,
                angleFromPosX: c.theta,
                label: 'F = ?',
                fxLabel: c.comp === 'x' ? `Fx = ${c.compVal} N` : `Fx = ${fmtNum(vx)} N`,
                fyLabel: c.comp === 'y' ? `Fy = ${c.compVal} N` : `Fy = ${fmtNum(vy)} N`,
            },
            ...mcq,
            hint: `由 ${compLabel} = F ${c.fn} ${c.theta}° 移項，得到 F = ${compLabel} ÷ ${c.fn} ${c.theta}°。`,
            stepsTex: [
                `${compLabel} = F${c.fnTex} \\;\\Rightarrow\\; F = \\dfrac{${c.compVal}}{${c.valTex}}`,
                `F = ${targetTex}`,
            ],
        };
    }

    function genSpecPair(rng, seq) {
        const angle = pick([30, 37, 45, 53, 60], rng);
        const scale = pick([10, 20, 30, 40], rng);
        let fxTex, fyTex, wrongSwapTex, wrongHalfTex, wrongSameTex;

        if (angle === 30) {
            fxTex = fmtRadical(scale / 2, 3);
            fyTex = fmtNum(scale / 2);
            wrongSwapTex = `(${fyTex},\\; ${fxTex})`;
            wrongHalfTex = `(${fmtNum(scale / 2)},\\; ${fmtNum(scale / 2)})`;
            wrongSameTex = `(${fmtRadical(scale / 2, 2)},\\; ${fmtNum(scale / 2)})`;
        } else if (angle === 60) {
            fxTex = fmtNum(scale / 2);
            fyTex = fmtRadical(scale / 2, 3);
            wrongSwapTex = `(${fyTex},\\; ${fxTex})`;
            wrongHalfTex = `(${fmtNum(scale / 2)},\\; ${fmtNum(scale / 2)})`;
            wrongSameTex = `(${fmtNum(scale / 2)},\\; ${fmtRadical(scale / 2, 2)})`;
        } else if (angle === 45) {
            fxTex = fmtRadical(scale / 2, 2);
            fyTex = fmtRadical(scale / 2, 2);
            wrongSwapTex = `(${fmtNum(scale / 2)},\\; ${fmtRadical(scale / 2, 3)})`;
            wrongHalfTex = `(${fmtNum(scale / 2)},\\; ${fmtNum(scale / 2)})`;
            wrongSameTex = `(${fmtRadical(scale, 2)},\\; ${fmtRadical(scale, 2)})`;
        } else if (angle === 37) {
            fxTex = fmtNum(roundClean(scale * 0.8, 1));
            fyTex = fmtNum(roundClean(scale * 0.6, 1));
            wrongSwapTex = `(${fyTex},\\; ${fxTex})`;
            wrongHalfTex = `(${fmtNum(scale / 2)},\\; ${fmtNum(scale / 2)})`;
            wrongSameTex = `(${fmtNum(roundClean(scale * 0.8, 1))},\\; ${fmtNum(roundClean(scale * 0.8, 1))})`;
        } else {
            fxTex = fmtNum(roundClean(scale * 0.6, 1));
            fyTex = fmtNum(roundClean(scale * 0.8, 1));
            wrongSwapTex = `(${fyTex},\\; ${fxTex})`;
            wrongHalfTex = `(${fmtNum(scale / 2)},\\; ${fmtNum(scale / 2)})`;
            wrongSameTex = `(${fmtNum(roundClean(scale * 0.6, 1))},\\; ${fmtNum(roundClean(scale * 0.6, 1))})`;
        }

        const targetTex = `(${fxTex},\\; ${fyTex})`;
        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！${angle}° 的 cos 與 sin 比例完全正確。` },
            [
                { tex: wrongSwapTex, feedback: `這是 sin 與 cos 對調後的分量組合，Fx 應乘 cos ${angle}°、Fy 應乘 sin ${angle}°。` },
                { tex: wrongHalfTex, feedback: `兩個分量並不會同時等於 F/2（那樣合成大小只有 F√2/2 ≠ F）。` },
                { tex: wrongSameTex, feedback: `對照 ${angle}° 的精確三角函數值再算一次。` },
                { tex: `(${fmtNum(scale)},\\; 0)`, feedback: `只有 θ = 0° 時力才完全落在 x 軸上。` },
            ],
            rng
        );

        const rad = angle * Math.PI / 180;
        const vx = roundClean(scale * Math.cos(rad), 2);
        const vy = roundClean(scale * Math.sin(rad), 2);

        return {
            id: `spec-pair-${angle}-${seq}`,
            type: 'mcq',
            category: 'special_angles',
            categoryLabel: CATEGORY_LABEL.special_angles,
            prompt: `大小 F = ${scale} N 的力位於第一象限，與 +x 軸夾角為 ${angle}°，下列何者為其分量 (Fx, Fy)（單位：N）？`,
            promptTex: `F = ${scale}\\,\\text{N},\\quad \\theta = ${angle}^\\circ`,
            diagram: {
                kind: 'single_axis',
                F: scale,
                vx,
                vy,
                theta: angle,
                refAxis: 'x',
                quad: 1,
                angleFromPosX: angle,
                label: `F = ${scale} N`,
                fxLabel: `Fx = ${fxTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`,
                fyLabel: `Fy = ${fyTex.replace(/\\sqrt\{(\d+)\}/g, '√$1')} N`,
            },
            ...mcq,
            hint: `記住 ${angle}° 的精確比：Fx = F cos ${angle}°、Fy = F sin ${angle}°。`,
            stepsTex: [
                `F_x = ${scale}\\cos ${angle}^\\circ = ${fxTex}\\,\\text{N}`,
                `F_y = ${scale}\\sin ${angle}^\\circ = ${fyTex}\\,\\text{N}`,
            ],
        };
    }

    // ======================================================================
    // 公開出題與判分 API
    // ======================================================================
    function generateQuestion(category, rng, seq) {
        const rand = rng || Math.random;
        const idx = seq || 0;
        if (category === 'components') {
            return rand() < 0.6 ? genCompAxis(rand, idx) : genCompIncline(rand, idx);
        }
        if (category === 'resultant') {
            const r = rand();
            if (r < 0.4) return genResPerpMag(rand, idx);
            if (r < 0.72) return genResPerpDir(rand, idx);
            return genResSpecialAngle(rand, idx);
        }
        if (category === 'methods') {
            return rand() < 0.48 ? genMethodsGraphical(rand, idx) : genMethodsOrthogonal(rand, idx);
        }
        if (category === 'special_angles') {
            return rand() < 0.55 ? genSpecInverse(rand, idx) : genSpecPair(rand, idx);
        }
        return genCompAxis(rand, idx);
    }

    function generateRound(mode, count, rng) {
        const rand = rng || Math.random;
        const n = count || 10;
        const out = [];

        if (mode === 'mixed') {
            // 確保混合回合 4 個子主題均衡出現
            const catOrder = [];
            for (let i = 0; i < n; i++) {
                catOrder.push(CATEGORIES[i % CATEGORIES.length]);
            }
            const shuffledCats = shuffle(catOrder, rand);
            for (let i = 0; i < n; i++) {
                out.push(generateQuestion(shuffledCats[i], rand, i));
            }
            return out;
        }

        const cat = CATEGORIES.includes(mode) ? mode : 'components';
        for (let i = 0; i < n; i++) {
            out.push(generateQuestion(cat, rand, i));
        }
        return out;
    }

    function gradeChoice(q, chosenIdx) {
        if (!q || !Array.isArray(q.choices) || !Number.isInteger(chosenIdx)) {
            return { correct: false, message: '無法判分，請重新選擇。' };
        }
        const correct = chosenIdx === q.correctIndex;
        const message = (q.choiceFeedback && q.choiceFeedback[chosenIdx])
            ? q.choiceFeedback[chosenIdx]
            : (correct ? '答對了！' : '再對照一次向量圖與三角函數關係。');
        return { correct, message };
    }

    return {
        CATEGORIES,
        CATEGORY_LABEL,
        SPECIAL_ANGLES,
        REVIEW_TOPICS,
        computeSandbox,
        generateQuestion,
        generateRound,
        gradeChoice,
    };
})();
