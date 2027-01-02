/**
 * KinematicsGraphsKit — 物理練習室 03：運動學圖形判讀（純物理／題庫與判分核心）
 *
 * 使用者：phypractice/kinematics-graphs.html（透過 kinematics-graphs-app.js 呼叫）
 *         .github/scripts/headless/verify/verify-kinematics-graphs.js
 *
 * 無任何 DOM 依賴，Node 可直接以 new Function 載入驗證。
 */
var KinematicsGraphsKit = (function () {
    'use strict';

    const CATEGORIES = ['slope', 'area', 'sign_motion', 'convert'];

    const CATEGORY_LABEL = {
        slope:       '斜率判讀',
        area:        '面積與位移',
        sign_motion: '方向與加減速',
        convert:     '圖形轉換',
    };

    const REVIEW_TOPICS = {
        slope: {
            num: '01',
            title: '斜率判讀',
            summary: 'x–t 圖斜率是速度，v–t 圖斜率是加速度。',
            desc: '判讀直線或折線圖時，先看縱軸物理量再算斜率。x–t 圖的斜率代表速度（水平線代表靜止）；v–t 圖的斜率代表加速度（水平線代表等速度）。斜率為負時，代表速度或加速度指向負方向。',
            equations: [
                'x\\text{–}t\\text{ 圖斜率}:\\; v = \\dfrac{\\Delta x}{\\Delta t}',
                'v\\text{–}t\\text{ 圖斜率}:\\; a = \\dfrac{\\Delta v}{\\Delta t}',
            ],
        },
        area: {
            num: '02',
            title: '面積與位移',
            summary: 'v–t 圖與時間軸圍成的面積，區分位移與路徑長。',
            desc: 'v–t 圖下方圍出的面積代表運動變化量。時間軸上方為正位移、下方為負位移；求「位移」要帶正負號代數相加，求「路徑長」則把各段面積取絕對值全部相加。',
            equations: [
                '\\Delta x = A_{\\text{上}} - A_{\\text{下}}',
                'd = A_{\\text{上}} + A_{\\text{下}}',
            ],
        },
        sign_motion: {
            num: '03',
            title: '方向與加減速',
            summary: '折返點看 v–t 穿過 0 的時刻，加減速看 v 與 a 是否同號。',
            desc: '加速度為負不代表一定減速！當速度與加速度「同號」時速率增加（加速），「異號」時速率減小（減速）。另外，v–t 圖的最高點是速度最大的時刻，物體折返發生在曲線穿過時間軸（v = 0）且變號的地方。',
            equations: [
                'v \\cdot a > 0 \\;\\Rightarrow\\; \\text{加速（速率變大）}',
                'v \\cdot a < 0 \\;\\Rightarrow\\; \\text{減速（速率變小）}',
            ],
        },
        convert: {
            num: '04',
            title: '圖形轉換',
            summary: '從 x–t 的曲線形狀推對應的 v–t 與 a–t 圖。',
            desc: '從 x–t 往 v–t 看斜率變化，從 v–t 往 a–t 再看一次斜率。等速運動在 x–t 是斜直線、v–t 是水平線、a–t 在零點；等加速度運動在 x–t 是拋物線、v–t 是斜直線、a–t 是水平線。',
            equations: [
                'x(t) = x_0 + v_0 t + \\dfrac{1}{2}at^2',
                'v(t) = v_0 + at,\\quad a(t) = a',
            ],
        },
    };

    function pick(arr, rng) {
        return arr[Math.floor(rng() * arr.length)];
    }

    function shuffle(arr, rng) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    }

    function roundClean(val, digits) {
        const d = digits === undefined ? 2 : digits;
        const p = Math.pow(10, d);
        const r = Math.round(val * p) / p;
        return Object.is(r, -0) ? 0 : r;
    }

    function buildChoices(correctItem, distractors, rng) {
        const seen = new Set([correctItem.tex]);
        const list = [{ tex: correctItem.tex, feedback: correctItem.feedback, correct: true }];
        for (const d of distractors) {
            if (list.length >= 4) break;
            if (!d || typeof d.tex !== 'string' || seen.has(d.tex)) continue;
            if (d.tex.includes('NaN') || d.tex.includes('undefined') || d.tex.includes('Infinity')) continue;
            seen.add(d.tex);
            list.push({ tex: d.tex, feedback: d.feedback || '再對照一次縱軸物理量與斜率／面積意義。', correct: false });
        }
        const shuffled = shuffle(list, rng);
        return {
            choices: shuffled.map(i => i.tex),
            choiceFeedback: shuffled.map(i => i.feedback),
            correctIndex: shuffled.findIndex(i => i.correct),
            answerDisplayTex: correctItem.tex,
        };
    }

    // ======================================================================
    // 雙圖沙盒純計算
    // ======================================================================
    function computeSandbox(v0, a, tMax) {
        const safeV0 = Number.isFinite(v0) ? v0 : 4;
        const safeA = Number.isFinite(a) ? a : -2;
        const T = Number.isFinite(tMax) && tMax > 0 ? tMax : 4;
        const steps = 40;
        const xtPoints = [];
        const vtPoints = [];

        for (let i = 0; i <= steps; i++) {
            const t = roundClean((T * i) / steps, 3);
            xtPoints.push({ t, y: roundClean(safeV0 * t + 0.5 * safeA * t * t, 3) });
            vtPoints.push({ t, y: roundClean(safeV0 + safeA * t, 3) });
        }

        const dx = roundClean(safeV0 * T + 0.5 * safeA * T * T, 2);
        const tTurn = safeA !== 0 ? -safeV0 / safeA : null;
        let dist;
        if (tTurn !== null && tTurn > 0 && tTurn < T) {
            const xTurn = safeV0 * tTurn + 0.5 * safeA * tTurn * tTurn;
            dist = roundClean(Math.abs(xTurn) + Math.abs(dx - xTurn), 2);
        } else {
            dist = roundClean(Math.abs(dx), 2);
        }

        let statusText = '等速度運動';
        if (safeV0 === 0 && safeA === 0) statusText = '靜止不動';
        else if (safeA === 0) statusText = safeV0 > 0 ? '正向等速度' : '負向等速度';
        else if (tTurn !== null && tTurn > 0 && tTurn < T) statusText = `在 t = ${roundClean(tTurn, 2)} s 折返`;
        else if (safeV0 * safeA > 0) statusText = '持續加速';
        else if (safeV0 * safeA < 0) statusText = '持續減速';
        else statusText = safeA > 0 ? '由靜止正向加速' : '由靜止負向加速';

        return {
            v0: safeV0,
            a: safeA,
            tMax: T,
            xtPoints,
            vtPoints,
            dx,
            dist,
            tTurn: (tTurn !== null && tTurn > 0 && tTurn < T) ? roundClean(tTurn, 2) : null,
            statusText,
            dxTex: `\\Delta x = ${dx}\\,\\text{m}`,
            distTex: `d = ${dist}\\,\\text{m}`,
        };
    }

    // ======================================================================
    // 類別 1：斜率判讀（slope）
    // ======================================================================
    function genSlope(rng, seq) {
        const isXt = rng() < 0.52;
        const unit = isXt ? '\\text{m/s}' : '\\text{m/s}^2';
        const plainUnit = isXt ? 'm/s' : 'm/s²';
        const qtyName = isXt ? '速度 v' : '加速度 a';
        const yLabel = isXt ? 'x (m)' : 'v (m/s)';
        const gLabel = isXt ? 'x–t' : 'v–t';

        const patterns = [
            // 正斜率 → 水平 → 負斜率
            {
                pts: [{ t: 0, y: 0 }, { t: 2, y: 8 }, { t: 4, y: 8 }, { t: 6, y: 0 }],
                segs: [
                    { idx: 0, slope: 4, dt: 2, dy: 8 },
                    { idx: 1, slope: 0, dt: 2, dy: 0 },
                    { idx: 2, slope: -4, dt: 2, dy: -8 },
                ],
            },
            {
                pts: [{ t: 0, y: 2 }, { t: 2, y: 10 }, { t: 5, y: 4 }, { t: 6, y: 4 }],
                segs: [
                    { idx: 0, slope: 4, dt: 2, dy: 8 },
                    { idx: 1, slope: -2, dt: 3, dy: -6 },
                    { idx: 2, slope: 0, dt: 1, dy: 0 },
                ],
            },
            {
                pts: [{ t: 0, y: 6 }, { t: 3, y: 0 }, { t: 5, y: -4 }, { t: 6, y: 0 }],
                segs: [
                    { idx: 0, slope: -2, dt: 3, dy: -6 },
                    { idx: 1, slope: -2, dt: 2, dy: -4 },
                    { idx: 2, slope: 4, dt: 1, dy: 4 },
                ],
            },
            {
                pts: [{ t: 0, y: -2 }, { t: 2, y: 4 }, { t: 4, y: 4 }, { t: 6, y: -2 }],
                segs: [
                    { idx: 0, slope: 3, dt: 2, dy: 6 },
                    { idx: 1, slope: 0, dt: 2, dy: 0 },
                    { idx: 2, slope: -3, dt: 2, dy: -6 },
                ],
            },
        ];

        const pat = pick(patterns, rng);
        const seg = pick(pat.segs, rng);
        const p1 = pat.pts[seg.idx];
        const p2 = pat.pts[seg.idx + 1];
        const targetTex = `${seg.slope}\\,${unit}`;

        const distractors = [
            {
                tex: `${-seg.slope}\\,${unit}`,
                feedback: `數值大小對了，但正負號相反！請用「末值 − 初值」除以 Δt。`,
            },
            {
                tex: `${seg.dy}\\,${unit}`,
                feedback: `這是縱軸變化量 Δ${isXt ? 'x' : 'v'}，還沒有除以時間間隔 Δt = ${seg.dt} s。`,
            },
            {
                tex: `${roundClean(p2.y / Math.max(1, p2.t), 1)}\\,${unit}`,
                feedback: `計算單一線段的斜率要用該段的變化量 Δ${isXt ? 'x' : 'v'}/Δt，不能直接拿終點值除以 t。`,
            },
            {
                tex: `${seg.slope + 2}\\,${unit}`,
                feedback: `重新讀出 (${p1.t}, ${p1.y}) 與 (${p2.t}, ${p2.y}) 兩端點座標再算斜率。`,
            },
            {
                tex: `0\\,${unit}`,
                feedback: `這一段線段並非水平線，${qtyName} 不為 0。`,
            },
            {
                tex: `${-2}\\,${unit}`,
                feedback: `這一段為水平線（縱軸數值不變），斜率為 0，不是負值。`,
            },
            {
                tex: `${4}\\,${unit}`,
                feedback: `請再讀一次兩端點的縱軸差值 Δ${isXt ? 'x' : 'v'}。`,
            },
            {
                tex: `${-4}\\,${unit}`,
                feedback: `請再讀一次兩端點的縱軸差值 Δ${isXt ? 'x' : 'v'} 與時間間隔 Δt。`,
            },
        ];

        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！${gLabel} 圖的斜率就是${qtyName}。` },
            distractors,
            rng
        );

        return {
            id: `kin-slope-${isXt ? 'xt' : 'vt'}-${seq}`,
            type: 'mcq',
            category: 'slope',
            categoryLabel: CATEGORY_LABEL.slope,
            prompt: `下圖為一物體的 ${gLabel} 圖，求 t = ${p1.t} s 至 t = ${p2.t} s 期間的${qtyName}。`,
            promptTex: `${isXt ? 'v' : 'a'} = \\dfrac{\\Delta ${isXt ? 'x' : 'v'}}{\\Delta t}`,
            diagram: {
                kind: 'graph_slope',
                graphType: isXt ? 'xt' : 'vt',
                points: pat.pts,
                segIndex: seg.idx,
                slopeVal: seg.slope,
                dt: seg.dt,
                dy: seg.dy,
                yLabel,
                slopeLabel: `${isXt ? 'v' : 'a'} = ${seg.slope} ${plainUnit}`,
            },
            ...mcq,
            hint: `讀取線段起點 (${p1.t}, ${p1.y}) 與終點 (${p2.t}, ${p2.y})，計算「縱軸變化 ÷ 橫軸時間變化」。`,
            stepsTex: [
                `${isXt ? 'v' : 'a'} = \\dfrac{${p2.y} - (${p1.y})}{${p2.t} - ${p1.t}} = \\dfrac{${seg.dy}}{${seg.dt}} = ${targetTex}`,
            ],
        };
    }

    // ======================================================================
    // 類別 2：面積與位移（area）
    // ======================================================================
    function genArea(rng, seq) {
        const askDisp = rng() < 0.55;
        const cases = [
            {
                pts: [{ t: 0, y: 6 }, { t: 2, y: 6 }, { t: 4, y: 0 }, { t: 6, y: -6 }],
                posArea: 18, negArea: 6,
                stepsNote: 'A_{\\text{上}} = \\dfrac{(2+4)\\times 6}{2} = 18\\,\\text{m},\\; A_{\\text{下}} = \\dfrac{2\\times 6}{2} = 6\\,\\text{m}',
            },
            {
                pts: [{ t: 0, y: 8 }, { t: 2, y: 0 }, { t: 4, y: -8 }],
                posArea: 8, negArea: 8,
                stepsNote: 'A_{\\text{上}} = \\dfrac{2\\times 8}{2} = 8\\,\\text{m},\\; A_{\\text{下}} = \\dfrac{2\\times 8}{2} = 8\\,\\text{m}',
            },
            {
                pts: [{ t: 0, y: 0 }, { t: 2, y: 6 }, { t: 4, y: 0 }, { t: 6, y: -4 }],
                posArea: 12, negArea: 4,
                stepsNote: 'A_{\\text{上}} = \\dfrac{4\\times 6}{2} = 12\\,\\text{m},\\; A_{\\text{下}} = \\dfrac{2\\times 4}{2} = 4\\,\\text{m}',
            },
            {
                pts: [{ t: 0, y: 4 }, { t: 3, y: 4 }, { t: 5, y: 0 }, { t: 6, y: -4 }],
                posArea: 16, negArea: 2,
                stepsNote: 'A_{\\text{上}} = \\dfrac{(3+5)\\times 4}{2} = 16\\,\\text{m},\\; A_{\\text{下}} = \\dfrac{1\\times 4}{2} = 2\\,\\text{m}',
            },
        ];

        const c = pick(cases, rng);
        const disp = c.posArea - c.negArea;
        const dist = c.posArea + c.negArea;
        const ans = askDisp ? disp : dist;
        const other = askDisp ? dist : disp;
        const targetTex = `${ans}\\,\\text{m}`;

        const distractors = [
            {
                tex: `${other}\\,\\text{m}`,
                feedback: askDisp
                    ? `這是「路徑長」（兩塊面積都取正相加）。題目問的是「位移」，時間軸下方面積必須當作負值！`
                    : `這是「位移」（上正下負相減）。題目問的是「路徑長」，必須把兩塊面積取絕對值相加！`,
            },
            {
                tex: `${c.posArea}\\,\\text{m}`,
                feedback: `漏算了時間軸下方的負向運動面積（${c.negArea} m）。`,
            },
            {
                tex: `${c.posArea * 2 - c.negArea}\\,\\text{m}`,
                feedback: `三角形面積記得要除以 2（底 × 高 ÷ 2）。`,
            },
            {
                tex: `${c.negArea - c.posArea}\\,\\text{m}`,
                feedback: `方向符號反了，上方正向面積 ${c.posArea} m 大於下方負向面積 ${c.negArea} m。`,
            },
            {
                tex: `${ans + 4}\\,\\text{m}`,
                feedback: `請把 v–t 圖在時間軸上方與下方的三角形／梯形面積分開計算後再加減。`,
            },
        ];

        const mcq = buildChoices(
            { tex: targetTex, feedback: `正確！${askDisp ? '位移 = 上方面積 − 下方面積' : '路徑長 = 上方面積 + 下方面積'}。` },
            distractors,
            rng
        );

        const tEnd = c.pts[c.pts.length - 1].t;
        return {
            id: `kin-area-${askDisp ? 'disp' : 'dist'}-${seq}`,
            type: 'mcq',
            category: 'area',
            categoryLabel: CATEGORY_LABEL.area,
            prompt: askDisp
                ? `下圖為物體的 v–t 圖，求 t = 0 至 t = ${tEnd} s 內的「位移」Δx。`
                : `下圖為物體的 v–t 圖，求 t = 0 至 t = ${tEnd} s 內的「路徑長」d。`,
            promptTex: askDisp ? '\\Delta x = A_{\\text{上}} - A_{\\text{下}}' : 'd = A_{\\text{上}} + A_{\\text{下}}',
            diagram: {
                kind: 'graph_area',
                points: c.pts,
                ask: askDisp ? 'disp' : 'dist',
                posArea: c.posArea,
                negArea: c.negArea,
                yLabel: 'v (m/s)',
            },
            ...mcq,
            hint: `先分別算出時間軸上方與下方的圖形面積，再判斷題目問的是帶正負號的位移，還是只算總長度的路徑長。`,
            stepsTex: [
                c.stepsNote,
                askDisp
                    ? `\\Delta x = ${c.posArea} - ${c.negArea} = ${disp}\\,\\text{m}`
                    : `d = ${c.posArea} + ${c.negArea} = ${dist}\\,\\text{m}`,
            ],
        };
    }

    // ======================================================================
    // 類別 3：方向與加減速（sign_motion）
    // ======================================================================
    function genSignMotion(rng, seq) {
        const sub = pick(['speed_check', 'turning_point'], rng);

        if (sub === 'turning_point') {
            const cases = [
                {
                    pts: [{ t: 0, y: 2 }, { t: 2, y: 6 }, { t: 4, y: 0 }, { t: 6, y: -4 }],
                    tTurn: 4, tPeak: 2,
                    note: 't = 2 s 是速度最大的時刻，真正折返是在 v = 0 且由正變負的 t = 4 s。',
                },
                {
                    pts: [{ t: 0, y: -4 }, { t: 1, y: -6 }, { t: 3, y: 0 }, { t: 6, y: 6 }],
                    tTurn: 3, tPeak: 1,
                    note: 't = 1 s 只是負向速率最快，真正折返是在 v = 0 且由負變正的 t = 3 s。',
                },
                {
                    pts: [{ t: 0, y: 6 }, { t: 2, y: 0 }, { t: 4, y: -4 }, { t: 6, y: -2 }],
                    tTurn: 2, tPeak: 4,
                    note: 'v–t 圖穿過時間軸（v = 0）的 t = 2 s 就是物體改變運動方向的時刻。',
                },
            ];
            const c = pick(cases, rng);
            const mcq = buildChoices(
                { tex: `t = ${c.tTurn}\\,\\text{s}`, feedback: `正確！${c.note}` },
                [
                    { tex: `t = ${c.tPeak}\\,\\text{s}`, feedback: `那是曲線的轉折尖點（加速度改變），不是速度歸零折返！折返要看 v = 0 穿越時間軸的點。` },
                    { tex: `t = 0\\,\\text{s}`, feedback: `t = 0 s 是開始運動的時刻，速度並非由正轉負或由負轉正。` },
                    { tex: `t = 6\\,\\text{s}`, feedback: `t = 6 s 時速度尚未穿過 0 變號。` },
                    { tex: `t = 5\\,\\text{s}`, feedback: `再仔細看曲線穿過 v = 0 水平軸的橫座標。` },
                ],
                rng
            );
            return {
                id: `kin-turn-${seq}`,
                type: 'mcq',
                category: 'sign_motion',
                categoryLabel: CATEGORY_LABEL.sign_motion,
                prompt: `下圖為物體的 v–t 圖，物體在哪一個時刻發生「折返」（改變運動方向）？`,
                promptTex: '\\text{折返條件}:\\; v = 0 \\text{ 且前後變號}',
                diagram: {
                    kind: 'graph_sign',
                    graphType: 'vt',
                    points: c.pts,
                    tTurn: c.tTurn,
                    yLabel: 'v (m/s)',
                },
                ...mcq,
                hint: `不要被曲線的「尖點」騙了！在 v–t 圖上，折返點必定落在 v = 0（穿越時間軸）的位置。`,
                stepsTex: [
                    `\\text{在 } t = ${c.tTurn}\\,\\text{s}\\text{ 時 } v = 0 \\text{ 且前後正負號相反}`,
                ],
            };
        }

        const intervals = [
            {
                label: 't = 2 s 至 t = 4 s',
                pts: [{ t: 0, y: 0 }, { t: 2, y: -2 }, { t: 4, y: -6 }, { t: 6, y: -6 }],
                t1: 2, t2: 4,
                vSign: '-', aSign: '-',
                ans: '\\text{負向加速（速率變大）}',
                correctFb: `正確！雖然 a < 0，但速度也是負的（v 與 a 同號），因此物體正在負向加速。`,
                wrongs: [
                    { tex: '\\text{負向減速（速率變小）}', feedback: `不能只看「a < 0」就當成減速！這段 v < 0 且 a < 0，同號代表速率變大。` },
                    { tex: '\\text{正向減速（速率變小）}', feedback: `整段曲線都在時間軸下方（v < 0），所以物體正在負方向運動。` },
                    { tex: '\\text{等速度運動}', feedback: `斜率不為 0，速度大小從 2 m/s 變到 6 m/s，不是等速。` },
                ],
            },
            {
                label: 't = 0 至 t = 3 s',
                pts: [{ t: 0, y: -6 }, { t: 3, y: 0 }, { t: 6, y: 6 }],
                t1: 0, t2: 3,
                vSign: '-', aSign: '+',
                ans: '\\text{負向減速（速率變小）}',
                correctFb: `正確！雖然斜率 a > 0，但速度 v < 0（異號），速率從 6 m/s 減到 0。`,
                wrongs: [
                    { tex: '\\text{負向加速（速率變大）}', feedback: `看速率變化：從 |v| = 6 減到 0，其實是在減速（v 與 a 異號）。` },
                    { tex: '\\text{正向加速（速率變大）}', feedback: `t = 0 至 3 s 時曲線在時間軸下方，速度仍為負。` },
                    { tex: '\\text{靜止不動}', feedback: `只有在 t = 3 s 那一瞬間 v = 0，整段都在運動。` },
                ],
            },
            {
                label: 't = 2 s 至 t = 5 s',
                pts: [{ t: 0, y: 6 }, { t: 2, y: 6 }, { t: 5, y: 0 }, { t: 6, y: -2 }],
                t1: 2, t2: 5,
                vSign: '+', aSign: '-',
                ans: '\\text{正向減速（速率變小）}',
                correctFb: `正確！v > 0 而斜率 a < 0（異號），物體正向減速直到停下。`,
                wrongs: [
                    { tex: '\\text{正向加速（速率變大）}', feedback: `速度從 6 m/s 降到 0，速率變小。` },
                    { tex: '\\text{負向加速（速率變大）}', feedback: `在 t = 5 s 之前曲線仍在時間軸上方，速度為正。` },
                    { tex: '\\text{等速度運動}', feedback: `斜直線代表等加速度，不是等速度。` },
                ],
            },
        ];

        const iv = pick(intervals, rng);
        const mcq = buildChoices({ tex: iv.ans, feedback: iv.correctFb }, iv.wrongs, rng);

        return {
            id: `kin-sign-speed-${seq}`,
            type: 'mcq',
            category: 'sign_motion',
            categoryLabel: CATEGORY_LABEL.sign_motion,
            prompt: `下圖為物體的 v–t 圖，在 ${iv.label} 這段時間內，物體的運動狀態為何？`,
            promptTex: '\\text{同號加速 } (v\\cdot a > 0),\\quad \\text{異號減速 } (v\\cdot a < 0)',
            diagram: {
                kind: 'graph_sign',
                graphType: 'vt',
                points: iv.pts,
                highlight: { t1: iv.t1, t2: iv.t2 },
                vSign: iv.vSign,
                aSign: iv.aSign,
                yLabel: 'v (m/s)',
            },
            ...mcq,
            hint: `分別判斷這段曲線「在時間軸上方還是下方」（v 的正負），以及「斜率往右上還是右下」（a 的正負）。`,
            stepsTex: [
                `v ${iv.vSign === '+' ? '> 0' : '< 0'},\\quad a ${iv.aSign === '+' ? '> 0' : '< 0'}`,
                iv.vSign === iv.aSign ? 'v\\cdot a > 0 \\;\\Rightarrow\\; \\text{加速}' : 'v\\cdot a < 0 \\;\\Rightarrow\\; \\text{減速}',
            ],
        };
    }

    // ======================================================================
    // 類別 4：圖形轉換（convert）
    // ======================================================================
    function genConvert(rng, seq) {
        const cases = [
            {
                graphType: 'xt',
                yLabel: 'x (m)',
                curveType: 'parabola_up',
                prompt: '下圖為物體的 x–t 拋物線圖（開口向上），則對應的 v–t 圖形為何？',
                ans: '\\text{斜率為正的斜直線}',
                fb: '正確！x–t 圖的切線斜率持續變大，因此 v–t 圖是一條斜率為正的直線。',
                wrongs: [
                    { tex: '\\text{平行時間軸的水平線}', feedback: '水平線代表等速度運動，其 x–t 圖應該是斜直線，不是拋物線。' },
                    { tex: '\\text{斜率為負的斜直線}', feedback: '開口向上代表斜率越來越大（a > 0），斜率應為正。' },
                    { tex: '\\text{開口向上的拋物線}', feedback: 'v–t 是 x–t 的斜率（微分一次），拋物線會降成斜直線。' },
                ],
                steps: ['x(t) = \\frac{1}{2}at^2 \\;(a>0) \\;\\Rightarrow\\; v(t) = at'],
            },
            {
                graphType: 'xt',
                yLabel: 'x (m)',
                curveType: 'parabola_down',
                prompt: '下圖為物體的 x–t 拋物線圖（開口向下），則對應的 v–t 圖形為何？',
                ans: '\\text{斜率為負的斜直線}',
                fb: '正確！開口向下代表斜率由正漸減到負（a < 0），對應斜率為負的 v–t 直線。',
                wrongs: [
                    { tex: '\\text{斜率為正的斜直線}', feedback: '開口向下表示切線斜率逐漸變小，加速度 a < 0。' },
                    { tex: '\\text{平行時間軸的水平線}', feedback: '水平線代表等速度，x–t 圖不會彎曲。' },
                    { tex: '\\text{通過原點且恆正的折線}', feedback: '這條拋物線經過頂點後斜率會變成負的。' },
                ],
                steps: ['x(t) = v_0 t - \\frac{1}{2}|a|t^2 \\;\\Rightarrow\\; v(t) = v_0 - |a|t'],
            },
            {
                graphType: 'xt',
                yLabel: 'x (m)',
                curveType: 'linear_pos',
                prompt: '下圖為物體的 x–t 斜直線（向右上方傾斜），則對應的 v–t 與 a–t 圖為何？',
                ans: 'v\\text{–}t:\\text{正值水平線},\\; a\\text{–}t:\\text{在 }0',
                fb: '正確！x–t 斜率固定為正代表等速度運動，所以 v 為正值常數、a = 0。',
                wrongs: [
                    { tex: 'v\\text{–}t:\\text{斜直線},\\; a\\text{–}t:\\text{正值水平線}', feedback: '這是等加速度運動的圖形，其 x–t 圖會是拋物線而非直線。' },
                    { tex: 'v\\text{–}t:\\text{在 }0,\\; a\\text{–}t:\\text{在 }0', feedback: 'v = 0 代表靜止不動，x–t 圖應為水平線。' },
                    { tex: 'v\\text{–}t:\\text{負值水平線},\\; a\\text{–}t:\\text{在 }0', feedback: 'x–t 圖向右上方傾斜，斜率為正而非負。' },
                ],
                steps: ['x(t) = v_0 t \\;\\Rightarrow\\; v(t) = v_0,\\; a(t) = 0'],
            },
            {
                graphType: 'vt',
                yLabel: 'v (m/s)',
                curveType: 'linear_pos',
                prompt: '下圖為物體的 v–t 斜直線（向右上方傾斜），則對應的 a–t 圖形為何？',
                ans: '\\text{正值的水平直線}',
                fb: '正確！v–t 斜率固定為正，因此加速度 a 是正值常數（水平直線）。',
                wrongs: [
                    { tex: '\\text{斜率為正的斜直線}', feedback: '斜率為正的斜直線代表加速度還在不斷變大，那樣 v–t 會是曲線。' },
                    { tex: '\\text{重疊在時間軸上 (}a=0\\text{)}', feedback: 'a = 0 代表等速度，v–t 圖應為水平線。' },
                    { tex: '\\text{負值的水平直線}', feedback: 'v–t 圖向右上方傾斜，斜率為正值。' },
                ],
                steps: ['v(t) = v_0 + at \\;(a>0) \\;\\Rightarrow\\; a(t) = \\text{正值常數}'],
            },
            {
                graphType: 'vt',
                yLabel: 'v (m/s)',
                curveType: 'flat_pos',
                prompt: '下圖為物體的 v–t 水平直線（v > 0），則對應的 a–t 圖形為何？',
                ans: '\\text{重疊在時間軸上 (}a=0\\text{)}',
                fb: '正確！速度維持定值沒有改變，斜率為 0，因此加速度 a 恆為 0。',
                wrongs: [
                    { tex: '\\text{正值的水平直線}', feedback: 'v 為正值常數並不代表 a > 0；加速度看的是「速度變化率」。' },
                    { tex: '\\text{斜率為正的斜直線}', feedback: '這代表加速度持續增加，與等速度運動不符。' },
                    { tex: '\\text{負值的水平直線}', feedback: '速度完全沒有變小，加速度為 0。' },
                ],
                steps: ['v(t) = \\text{const} \\;\\Rightarrow\\; a = \\dfrac{\\Delta v}{\\Delta t} = 0'],
            },
        ];

        const c = pick(cases, rng);
        const mcq = buildChoices({ tex: c.ans, feedback: c.fb }, c.wrongs, rng);

        return {
            id: `kin-conv-${c.graphType}-${c.curveType}-${seq}`,
            type: 'mcq',
            category: 'convert',
            categoryLabel: CATEGORY_LABEL.convert,
            prompt: c.prompt,
            promptTex: c.graphType === 'xt' ? 'x\\text{–}t \\;\\xrightarrow{\\text{斜率}}\\; v\\text{–}t' : 'v\\text{–}t \\;\\xrightarrow{\\text{斜率}}\\; a\\text{–}t',
            diagram: {
                kind: 'graph_convert',
                graphType: c.graphType,
                curveType: c.curveType,
                yLabel: c.yLabel,
            },
            ...mcq,
            hint: `記住：由 x–t 轉到 v–t、或由 v–t 轉到 a–t，都是讀取原圖「切線斜率」的變化趨勢。`,
            stepsTex: c.steps,
        };
    }

    function generateQuestion(category, rng, seq) {
        const rand = rng || Math.random;
        const idx = seq || 0;
        if (category === 'slope') return genSlope(rand, idx);
        if (category === 'area') return genArea(rand, idx);
        if (category === 'sign_motion') return genSignMotion(rand, idx);
        if (category === 'convert') return genConvert(rand, idx);
        return genSlope(rand, idx);
    }

    function generateRound(mode, count, rng) {
        const rand = rng || Math.random;
        const n = count || 10;
        const out = [];
        if (mode === 'mixed') {
            const order = [];
            for (let i = 0; i < n; i++) order.push(CATEGORIES[i % CATEGORIES.length]);
            const shuffled = shuffle(order, rand);
            for (let i = 0; i < n; i++) out.push(generateQuestion(shuffled[i], rand, i));
            return out;
        }
        const cat = CATEGORIES.includes(mode) ? mode : 'slope';
        for (let i = 0; i < n; i++) out.push(generateQuestion(cat, rand, i));
        return out;
    }

    function gradeChoice(q, chosenIdx) {
        if (!q || !Array.isArray(q.choices) || !Number.isInteger(chosenIdx)) {
            return { correct: false, message: '無法判分，請重新選擇。' };
        }
        const correct = chosenIdx === q.correctIndex;
        const message = (q.choiceFeedback && q.choiceFeedback[chosenIdx])
            ? q.choiceFeedback[chosenIdx]
            : (correct ? '答對了！' : '再檢查一次縱軸物理量與斜率／面積意義。');
        return { correct, message };
    }

    return {
        CATEGORIES,
        CATEGORY_LABEL,
        REVIEW_TOPICS,
        computeSandbox,
        generateQuestion,
        generateRound,
        gradeChoice,
    };
})();
