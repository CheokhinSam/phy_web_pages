/**
 * FreeBodyDiagramKit — 物理練習室 04：受力分析與自由體圖（純物理／題庫與判分核心）
 *
 * 使用者：phypractice/free-body-diagram.html（透過 free-body-diagram-app.js 呼叫）
 *         .github/scripts/headless/verify/verify-free-body-diagram.js
 *
 * 無任何 DOM 依賴，Node 可直接以 new Function 載入驗證。
 */
var FreeBodyDiagramKit = (function () {
    'use strict';

    const CATEGORIES = ['count_forces', 'friction_dir', 'action_reaction', 'normal_tension'];

    const CATEGORY_LABEL = {
        count_forces:    '受力個數與排雷',
        friction_dir:    '摩擦力方向判讀',
        action_reaction: '作用力與平衡',
        normal_tension:  '正向力與張力',
    };

    const REVIEW_TOPICS = {
        count_forces: {
            num: '01',
            title: '受力個數與排雷',
            summary: '只畫真正有施力者的力，不畫「慣性推力」或獨立「向心力」。',
            desc: '畫自由體圖的原則是「每個力都要說得出是誰施的」：重力來自地球、正向力與摩擦力來自接觸面、張力來自繩子。拋出的球在空中不會多出往前的推力，圓周運動的向心力也是由既有合力扮演。',
            equations: [
                '\\text{場力（重力）} + \\text{接觸力（正向力、摩擦力、張力、外力）}',
                '\\text{等速直線}:\\; \\sum \\vec{F} = 0 \\;\\text{（不需往前推力）}',
            ],
        },
        friction_dir: {
            num: '02',
            title: '摩擦力方向判讀',
            summary: '永遠阻礙「相對接觸面」的滑動或滑動趨勢。',
            desc: '摩擦力不一定與物體的運動方向相反！它阻礙的是兩個接觸面之間的「相對運動」或「相對滑動趨勢」。例如人往前走路、或剛放上輸送帶的木塊，摩擦力反而是朝前提供加速的動力。',
            equations: [
                'f_s \\le \\mu_s N,\\quad f_k = \\mu_k N',
                '\\vec{f}\\;\\text{反抗「相對接觸面滑動」的方向}',
            ],
        },
        action_reaction: {
            num: '03',
            title: '作用力與平衡',
            summary: '區分「牛頓第三定律成對力」與「同一物體二力平衡」。',
            desc: '作用力與反作用力必定大小相等、方向相反、同時存在，而且「作用在兩個不同物體上」（主詞與受詞對調）。二力平衡則是兩個力同時作用在「同一個物體」上使合力為零。',
            equations: [
                '\\text{作用力與反作用力}:\\; \\vec{F}_{A\\to B} = -\\vec{F}_{B\\to A}',
                '\\text{二力平衡}:\\; \\vec{F}_1 + \\vec{F}_2 = 0\\;\\text{（作用於同一物體）}',
            ],
        },
        normal_tension: {
            num: '04',
            title: '正向力與張力',
            summary: '正向力不一定等於 mg；電梯加速與斜向施力會改變 N。',
            desc: '只有水平面上無其他鉛直分力且無鉛直加速度時，正向力才等於 mg。若斜向上拉物體會減小正向力，斜向下壓會增大正向力；電梯向上加速時地板正向力大於重力（超重），向下加速時則小於重力（失重）。',
            equations: [
                '\\text{斜向上拉 } F:\\; N = mg - F\\sin\\theta',
                '\\text{電梯加速度 } a:\\; N = m(g + a)',
            ],
        },
    };

    const SANDBOX_SCENES = [
        {
            id: 'incline_rest',
            title: '斜面靜止',
            caption: '木塊靜止於粗糙斜面上：共有 3 個真實受力，靜摩擦力朝斜面右上防止下滑。',
            sceneKind: 'incline',
            forces: [
                { role: 'weight', label: 'W', dir: 'down', desc: '地球對木塊的重力（鉛直向下）' },
                { role: 'normal', label: 'N', dir: 'incline_norm', desc: '斜面垂直表面給木塊的正向力' },
                { role: 'friction', label: 'fs', dir: 'incline_up', desc: '粗糙斜面沿斜面向上抵住滑動趨勢' },
            ],
            phantom: {
                label: '下滑力(?)',
                dir: 'incline_down',
                warn: '「下滑力」只是重力 W 沿斜面方向的分力 mg sin θ，不能在已經畫了 W 的自由體圖上再重複畫一次！',
            },
        },
        {
            id: 'incline_slide_up',
            title: '粗糙斜面上滑',
            caption: '木塊被推出後靠慣性沿粗糙斜面向上滑行（不再有手推著）：動摩擦力朝斜面向下。',
            sceneKind: 'incline',
            forces: [
                { role: 'weight', label: 'W', dir: 'down', desc: '地球對木塊的重力（鉛直向下）' },
                { role: 'normal', label: 'N', dir: 'incline_norm', desc: '斜面垂直給木塊的正向力' },
                { role: 'friction', label: 'fk', dir: 'incline_down', desc: '相對斜面向上滑，故動摩擦力沿斜面向下' },
            ],
            phantom: {
                label: '向上推力(?)',
                dir: 'incline_up',
                warn: '手已經離開木塊了！向上滑行是因為慣性，並沒有一個「向上的推力」一直跟著木塊。',
            },
        },
        {
            id: 'angled_pull',
            title: '斜上拉動',
            caption: '粗糙水平面上以斜向上拉力 F 拉動木塊向右等速滑行：拉力垂直分力分擔了部分重量。',
            sceneKind: 'flat',
            forces: [
                { role: 'weight', label: 'W', dir: 'down', desc: '重力鉛直向下' },
                { role: 'normal', label: 'N', dir: 'up_short', desc: '正向力 N = mg − F sin θ（比 W 小）' },
                { role: 'applied', label: 'F', dir: 'up_right', desc: '繩子或手的斜向上拉力' },
                { role: 'friction', label: 'fk', dir: 'left', desc: '粗糙地面向左的動摩擦力' },
            ],
            phantom: {
                label: '慣性力(?)',
                dir: 'right_dash',
                warn: '等速向右時，水平方向已由 F cos θ 與 fk 平衡，不需額外畫一個「向右的慣性力」。',
            },
        },
        {
            id: 'projectile_air',
            title: '空中斜拋',
            caption: '忽略空氣阻力，球離開手後在空中飛行：只受單一力——地球的重力 W。',
            sceneKind: 'air',
            forces: [
                { role: 'weight', label: 'W', dir: 'down', desc: '整個飛行過程中只有地球施加的重力' },
            ],
            phantom: {
                label: '向前推力(?)',
                dir: 'up_right',
                warn: '球離開手後就沒有人再推它了！向前飛行是靠出手瞬間的速度（慣性），不存在切線推力。',
            },
        },
        {
            id: 'horizontal_circle',
            title: '轉盤等速圓周',
            caption: '木塊隨水平粗糙轉盤等速轉動而不滑動：由靜摩擦力 fs 提供指向圓心的向心力。',
            sceneKind: 'circle',
            forces: [
                { role: 'weight', label: 'W', dir: 'down', desc: '重力鉛直向下' },
                { role: 'normal', label: 'N', dir: 'up', desc: '轉盤給的正向力（與 W 平衡）' },
                { role: 'friction', label: 'fs', dir: 'left', desc: '指向圓心的靜摩擦力（扮演向心力）' },
            ],
            phantom: {
                label: '離心力/獨立向心力(?)',
                dir: 'right_dash',
                warn: '在地面慣性座標系下，不要額外畫「離心力」，也不要在畫了 fs 之後又重複畫一條獨立的「向心力」！',
            },
        },
    ];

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

    function buildChoices(correctItem, distractors, rng) {
        const seen = new Set([correctItem.tex]);
        const list = [{ tex: correctItem.tex, feedback: correctItem.feedback, correct: true }];
        for (const d of distractors) {
            if (list.length >= 4) break;
            if (!d || typeof d.tex !== 'string' || seen.has(d.tex)) continue;
            if (d.tex.includes('NaN') || d.tex.includes('undefined') || d.tex.includes('Infinity')) continue;
            seen.add(d.tex);
            list.push({ tex: d.tex, feedback: d.feedback || '再確認一次每個力是由哪個物體施加的。', correct: false });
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
    // 類別 1：受力個數與排雷（count_forces）
    // ======================================================================
    function genCountForces(rng, seq) {
        const scenarios = [
            {
                prompt: '忽略空氣阻力，一顆球斜向拋出後在空中飛行（尚未落地）。此時球一共受到幾個真實的力？',
                sceneKind: 'air',
                ans: '1\\,\\text{個}',
                correctFb: '正確！離手後不再接觸任何物體，整個飛行過程只受地球重力 W。',
                wrongs: [
                    { tex: '2\\,\\text{個}', feedback: '常見陷阱是把「向前的慣性推力」算進去。球離手後沒有施力者再推它了。' },
                    { tex: '3\\,\\text{個}', feedback: '已忽略空氣阻力且未接觸地面，除了重力外沒有其他受力。' },
                    { tex: '0\\,\\text{個}', feedback: '即使在最高點瞬間速度為 0，地球重力 W 依然存在。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }],
                steps: ['\\text{真實受力僅有重力 } W \\;\\Rightarrow\\; 1\\,\\text{個}'],
            },
            {
                prompt: '一冰塊在完全光滑（無摩擦）的水平冰面上向右等速度滑行。冰塊一共受到幾個真實的力？',
                sceneKind: 'flat',
                ans: '2\\,\\text{個}',
                correctFb: '正確！等速直線運動合力為零，只受鉛直向下的重力 W 與向上的正向力 N。',
                wrongs: [
                    { tex: '3\\,\\text{個}', feedback: '等速運動不需要「向右的推力」維持！沒有施力者接觸推它。' },
                    { tex: '1\\,\\text{個}', feedback: '除了地球重力外，冰面還會提供向上的正向力 N 支撐它。' },
                    { tex: '4\\,\\text{個}', feedback: '光滑面無摩擦力，也沒有額外的水平推力。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'up' }],
                steps: ['\\text{鉛直：} W, N \\text{ 平衡；水平：無摩擦、無推力} \\;\\Rightarrow\\; 2\\,\\text{個}'],
            },
            {
                prompt: '木塊被往上推出後，靠慣性沿「粗糙」斜面向上滑行（手已離場）。此時木塊共受到幾個力？',
                sceneKind: 'incline',
                ans: '3\\,\\text{個}',
                correctFb: '正確！重力 W、斜面正向力 N、以及沿斜面向下的動摩擦力 fk，共 3 個。',
                wrongs: [
                    { tex: '4\\,\\text{個}', feedback: '常見陷阱是多畫一個「沿斜面向上的推力」或把重力分力 mg sin θ 重複計算。' },
                    { tex: '2\\,\\text{個}', feedback: '題目說是「粗糙」斜面，不能漏掉沿斜面向下的動摩擦力 fk。' },
                    { tex: '5\\,\\text{個}', feedback: '每個力都要找得到施力者，這裡只有地球與粗糙斜面兩個施力來源。' },
                ],
                forces: [
                    { role: 'weight', label: 'W', dir: 'down' },
                    { role: 'normal', label: 'N', dir: 'incline_norm' },
                    { role: 'friction', label: 'fk', dir: 'incline_down' },
                ],
                steps: ['W\\text{（地球）}+ N\\text{（斜面）}+ f_k\\text{（粗糙面）} \\;\\Rightarrow\\; 3\\,\\text{個}'],
            },
            {
                prompt: '木塊放在水平「粗糙」轉盤上隨轉盤等速圓周運動（未滑動）。以地面座標分析，木塊共受幾個力？',
                sceneKind: 'circle',
                ans: '3\\,\\text{個}',
                correctFb: '正確！重力 W、正向力 N、以及指向圓心的靜摩擦力 fs（由它扮演向心力）。',
                wrongs: [
                    { tex: '4\\,\\text{個}', feedback: '「向心力」是合力的稱呼，不是額外獨立的一個力！不要在 fs 之外再加畫一次。' },
                    { tex: '2\\,\\text{個}', feedback: '轉彎需要指向圓心的力，不能漏掉靜摩擦力 fs。' },
                    { tex: '5\\,\\text{個}', feedback: '在地面慣性座標系下，沒有離心力，也沒有切線推力。' },
                ],
                forces: [
                    { role: 'weight', label: 'W', dir: 'down' },
                    { role: 'normal', label: 'N', dir: 'up' },
                    { role: 'friction', label: 'fs', dir: 'left' },
                ],
                steps: ['W, N, f_s\\;(\\text{其中 } f_s \\text{ 提供向心力}) \\;\\Rightarrow\\; 3\\,\\text{個}'],
            },
            {
                prompt: '一物體從靜止沿「光滑」斜面下滑（無摩擦）。此時物體一共受到幾個力？',
                sceneKind: 'incline',
                ans: '2\\,\\text{個}',
                correctFb: '正確！光滑面無摩擦力，只受鉛直向下的重力 W 與垂直斜面的正向力 N。',
                wrongs: [
                    { tex: '3\\,\\text{個}', feedback: '光滑斜面沒有摩擦力，也不要把「下滑分力」另外算成一個力。' },
                    { tex: '1\\,\\text{個}', feedback: '斜面接觸面仍然施加了垂直斜面的正向力 N。' },
                    { tex: '4\\,\\text{個}', feedback: '只有地球與光滑斜面施加力，共 2 個。' },
                ],
                forces: [
                    { role: 'weight', label: 'W', dir: 'down' },
                    { role: 'normal', label: 'N', dir: 'incline_norm' },
                ],
                steps: ['W\\text{（地球）}+ N\\text{（斜面）} \\;\\Rightarrow\\; 2\\,\\text{個}'],
            },
        ];

        const s = pick(scenarios, rng);
        const mcq = buildChoices({ tex: s.ans, feedback: s.correctFb }, s.wrongs, rng);
        return {
            id: `fbd-cnt-${seq}`,
            type: 'mcq',
            category: 'count_forces',
            categoryLabel: CATEGORY_LABEL.count_forces,
            prompt: s.prompt,
            promptTex: '',
            diagram: { kind: s.sceneKind, forces: s.forces },
            ...mcq,
            hint: '逐一檢查：「地球給的場力」＋「每一個實際接觸的物體給的接觸力」。',
            stepsTex: s.steps,
        };
    }

    // ======================================================================
    // 類別 2：摩擦力方向判讀（friction_dir）
    // ======================================================================
    function genFrictionDir(rng, seq) {
        const scenarios = [
            {
                prompt: '一木塊靜止停在粗糙斜面上，斜面給木塊的靜摩擦力 fs 方向為何？',
                sceneKind: 'incline',
                ans: '\\text{沿斜面向上}',
                correctFb: '正確！木塊有往斜下方滑動的趨勢，故靜摩擦力沿斜面向上抵住它。',
                wrongs: [
                    { tex: '\\text{沿斜面向下}', feedback: '如果靜摩擦力也向下，木塊會加速下滑，無法靜止。' },
                    { tex: '\\text{鉛直向上}', feedback: '摩擦力必定「平行」於接觸面，不會鉛直向上。' },
                    { tex: '\\text{水平向左}', feedback: '摩擦力沿接觸面方向，而非水平方向。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'incline_norm' }, { role: 'friction', label: 'fs', dir: 'incline_up' }],
            },
            {
                prompt: '木塊被推出後沿粗糙斜面「向上滑行」，此時動摩擦力 fk 方向為何？',
                sceneKind: 'incline',
                ans: '\\text{沿斜面向下}',
                correctFb: '正確！木塊相對斜面向上滑，故動摩擦力沿斜面向下阻礙滑動。',
                wrongs: [
                    { tex: '\\text{沿斜面向上}', feedback: '摩擦力阻礙相對滑動；既然木塊正在向上滑，動摩擦力必然向下。' },
                    { tex: '\\text{垂直斜面向外}', feedback: '垂直斜面的是正向力 N，摩擦力平行於斜面。' },
                    { tex: '\\text{無摩擦力}', feedback: '題目明說斜面粗糙且正在滑動，必有動摩擦力 fk。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'incline_norm' }, { role: 'friction', label: 'fk', dir: 'incline_down' }],
            },
            {
                prompt: '一箱子剛被輕輕放上「向右等速移動」的粗糙水平輸送帶上（初速為 0），剛放上去瞬間箱子受摩擦力方向為何？',
                sceneKind: 'conveyor',
                ans: '\\text{水平向右}',
                correctFb: '正確！箱子剛放上去時相對皮帶「向左滑」，故皮帶給箱子的動摩擦力向右，推動箱子加速！',
                wrongs: [
                    { tex: '\\text{水平向左}', feedback: '別背「摩擦力永遠與運動方向相反」！剛放上去是皮帶帶動箱子向右加速，力必須向右。' },
                    { tex: '\\text{無摩擦力}', feedback: '箱子初速 0、皮帶向右動，兩者有相對滑動，必受動摩擦力。' },
                    { tex: '\\text{鉛直向上}', feedback: '摩擦力一定平行於接觸面（水平方向）。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'up' }, { role: 'friction', label: 'fk', dir: 'right' }],
            },
            {
                prompt: '人站在粗糙地面上「加速向右步行」，腳底與地面不打滑。此時地面給鞋底的靜摩擦力方向為何？',
                sceneKind: 'flat',
                ans: '\\text{水平向右}',
                correctFb: '正確！腳掌往後蹬地（有向左滑的趨勢），因此地面給人的靜摩擦力向右，成為往前加速的動力。',
                wrongs: [
                    { tex: '\\text{水平向左}', feedback: '若地面給人的摩擦力向左，人就無法向右加速前進了！' },
                    { tex: '\\text{鉛直向上}', feedback: '鉛直向上的是正向力 N，摩擦力在水平方向。' },
                    { tex: '\\text{無摩擦力}', feedback: '在完全無摩擦的冰面上無法蹬地前進，所以必須有向右的靜摩擦力。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'up' }, { role: 'friction', label: 'fs', dir: 'right' }],
            },
            {
                prompt: '木塊在粗糙水平桌面上被水平向右拉動且「等速度」向右滑行，地面給木塊的摩擦力方向為何？',
                sceneKind: 'flat',
                ans: '\\text{水平向左}',
                correctFb: '正確！木塊相對地面向右滑行，故動摩擦力向左，與拉力平衡。',
                wrongs: [
                    { tex: '\\text{水平向右}', feedback: '若摩擦力也向右，合力向右會加速而非等速。' },
                    { tex: '\\text{無摩擦力}', feedback: '等速滑行需要向左的動摩擦力抵銷向右的拉力。' },
                    { tex: '\\text{鉛直向下}', feedback: '摩擦力平行於接觸面，不會鉛直向下。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'up' }, { role: 'applied', label: 'F', dir: 'right' }, { role: 'friction', label: 'fk', dir: 'left' }],
            },
        ];

        const s = pick(scenarios, rng);
        const mcq = buildChoices({ tex: s.ans, feedback: s.correctFb }, s.wrongs, rng);
        return {
            id: `fbd-fric-${seq}`,
            type: 'mcq',
            category: 'friction_dir',
            categoryLabel: CATEGORY_LABEL.friction_dir,
            prompt: s.prompt,
            promptTex: '',
            diagram: { kind: s.sceneKind, forces: s.forces },
            ...mcq,
            hint: '想像「如果接觸面突然變完全光滑」，物體會相對接觸面往哪滑？摩擦力就指向相反方向。',
            stepsTex: [`\\text{摩擦力方向} = ${s.ans}`],
        };
    }

    // ======================================================================
    // 類別 3：作用力與平衡（action_reaction）
    // ======================================================================
    function genActionReaction(rng, seq) {
        const scenarios = [
            {
                prompt: '一本書靜止放在水平桌面上。「地球吸引書的重力」之反作用力為何？',
                sceneKind: 'flat',
                ans: '\\text{書吸引地球的引力}',
                correctFb: '正確！主詞與受詞對調（「地球→書」的成對力是「書→地球」），兩者皆為萬有引力。',
                wrongs: [
                    { tex: '\\text{桌面支撐書的正向力}', feedback: '這是常見大陷阱！「桌面→書的正向力」與「重力」都作用在書上，屬於「二力平衡」，不是作用力與反作用力。' },
                    { tex: '\\text{書壓桌面的壓力}', feedback: '書壓桌面的成對力是「桌面支撐書的正向力」（接觸力配接觸力），不是引力。' },
                    { tex: '\\text{地心給桌子的吸引力}', feedback: '受力對象必須是原施力者（地球）與原受力者（書）互換。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'normal', label: 'N', dir: 'up' }],
            },
            {
                prompt: '一盞吊燈用細繩靜止懸掛在天花板上。「繩子向上拉吊燈的張力」之反作用力為何？',
                sceneKind: 'hanging',
                ans: '\\text{吊燈向下拉繩子的力}',
                correctFb: '正確！作用在兩個不同物體上：「繩子拉吊燈」↔「吊燈拉繩子」。',
                wrongs: [
                    { tex: '\\text{地球吸引吊燈的重力}', feedback: '重力與張力都作用在「吊燈」身上，屬於二力平衡，不是牛頓第三定律成對力。' },
                    { tex: '\\text{天花板向上拉繩子的力}', feedback: '這是繩子另一端的力，兩者是作用在「繩子」上的平衡力。' },
                    { tex: '\\text{地球吸引繩子的重力}', feedback: '性質不同（重力 vs 張力），不構成作用力與反作用力。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }, { role: 'applied', label: 'T', dir: 'up' }],
            },
            {
                prompt: '兩人站在光滑冰面上互相推對方（甲體重 80 kg、乙體重 40 kg），忽略摩擦，推開瞬間兩人受力大小比較為何？',
                sceneKind: 'flat',
                ans: 'F_{\\text{甲受}} = F_{\\text{乙受}}',
                correctFb: '正確！作用力與反作用力必定大小相等；質量小的乙加速度較大，但受力一樣大。',
                wrongs: [
                    { tex: 'F_{\\text{甲受}} > F_{\\text{乙受}}', feedback: '體重較重並不會受到比較大的反作用力，兩人受力大小始終相等。' },
                    { tex: 'F_{\\text{甲受}} < F_{\\text{乙受}}', feedback: '乙會飛得比較快是因為質量較小（a = F/m），而不是受力比較大！' },
                    { tex: '\\text{看誰先用力推決定}', feedback: '牛頓第三定律的成對力同時產生、大小永遠相等，與誰先出手無關。' },
                ],
                forces: [{ role: 'applied', label: 'F₁', dir: 'right' }, { role: 'friction', label: 'F₂', dir: 'left' }],
            },
            {
                prompt: '一顆蘋果從樹上自由落下（不計空氣阻力）。下列哪一項敘述正確？',
                sceneKind: 'air',
                ans: '\\text{地球與蘋果互吸的力大小相等}',
                correctFb: '正確！萬有引力是一對作用力與反作用力，大小永遠相等（只是地球質量極大，幾乎看不到它加速）。',
                wrongs: [
                    { tex: '\\text{地球吸蘋果的力遠大於蘋果吸地球}', feedback: '這是直覺迷思！作用力與反作用力大小永遠相等，加速度大小才因質量不同而懸殊。' },
                    { tex: '\\text{蘋果受到重力與慣性力互相平衡}', feedback: '自由落體只有單一重力，合力不為零，所以正在向下加速。' },
                    { tex: '\\text{蘋果吸地球的力為零}', feedback: '只要兩者皆有質量，就會互相施加等大反向的萬有引力。' },
                ],
                forces: [{ role: 'weight', label: 'W', dir: 'down' }],
            },
        ];

        const s = pick(scenarios, rng);
        const mcq = buildChoices({ tex: s.ans, feedback: s.correctFb }, s.wrongs, rng);
        return {
            id: `fbd-ar-${seq}`,
            type: 'mcq',
            category: 'action_reaction',
            categoryLabel: CATEGORY_LABEL.action_reaction,
            prompt: s.prompt,
            promptTex: '',
            diagram: { kind: s.sceneKind, forces: s.forces },
            ...mcq,
            hint: '檢查方法：把「A 施給 B」的主詞受詞直接對調成「B 施給 A」，而且力的性質要相同。',
            stepsTex: [`\\vec{F}_{A\\to B} = -\\vec{F}_{B\\to A}`],
        };
    }

    // ======================================================================
    // 類別 4：正向力與張力（normal_tension）
    // ======================================================================
    function genNormalTension(rng, seq) {
        const sub = pick(['elevator', 'angled_pull', 'angled_push', 'stacked'], rng);

        if (sub === 'elevator') {
            const m = pick([40, 50, 60], rng);
            const a = pick([2, 4], rng);
            const up = rng() < 0.5;
            const g = 10;
            const N = up ? m * (g + a) : m * (g - a);
            const wrongOpp = up ? m * (g - a) : m * (g + a);
            const mg = m * g;
            const mcq = buildChoices(
                { tex: `${N}\\,\\text{N}`, feedback: `正確！電梯向${up ? '上' : '下'}加速，N = m(g ${up ? '+' : '−'} a) = ${N} N（${up ? '超重' : '失重'}）。` },
                [
                    { tex: `${mg}\\,\\text{N}`, feedback: `只有電梯靜止或「等速度」時 N 才等於 mg = ${mg} N；有加速度時必須列 N − mg = ma。` },
                    { tex: `${wrongOpp}\\,\\text{N}`, feedback: `正負號搞反了！電梯向${up ? '上' : '下'}加速時合力向${up ? '上' : '下'}，所以 N ${up ? '>' : '<'} mg。` },
                    { tex: `${m * a}\\,\\text{N}`, feedback: `${m * a} N 是合力 ma，不是地板給人的正向力 N。` },
                ],
                rng
            );
            return {
                id: `fbd-elev-${up ? 'up' : 'dn'}-${seq}`,
                type: 'mcq',
                category: 'normal_tension',
                categoryLabel: CATEGORY_LABEL.normal_tension,
                prompt: `質量 ${m} kg 的人站在電梯內的體重計上，電梯以 a = ${a} m/s² 向${up ? '上' : '下'}加速（取 g = 10 m/s²）。求體重計讀數（正向力 N）。`,
                promptTex: `m = ${m}\\,\\text{kg},\\quad a = ${a}\\,\\text{m/s}^2 \\;(\\text{向${up ? '上' : '下'}})`,
                diagram: {
                    kind: 'elevator',
                    dir: up ? 'up' : 'down',
                    forces: [
                        { role: 'weight', label: `W=${mg}N`, dir: 'down' },
                        { role: 'normal', label: `N=${N}N`, dir: up ? 'up' : 'up_short' },
                    ],
                },
                ...mcq,
                hint: `向上為正：合力 ΣF = N − mg = ma（向下加速時 a 為負）。`,
                stepsTex: [
                    up ? `N - mg = ma \\;\\Rightarrow\\; N = ${m}(10 + ${a}) = ${N}\\,\\text{N}` : `mg - N = ma \\;\\Rightarrow\\; N = ${m}(10 - ${a}) = ${N}\\,\\text{N}`,
                ],
            };
        }

        if (sub === 'angled_pull') {
            const m = pick([4, 5, 6, 8], rng);
            const F = pick([10, 20, 30], rng);
            const mg = m * 10;
            const fy = Math.round(F * 0.6); // 37°
            const N = mg - fy;
            const mcq = buildChoices(
                { tex: `${N}\\,\\text{N}`, feedback: `正確！斜向上拉的鉛直分力 F sin 37° 分擔了部分重量，故 N = mg − F sin 37° = ${N} N。` },
                [
                    { tex: `${mg}\\,\\text{N}`, feedback: '有斜向上的拉力分力時，正向力會變小，不再等於 mg！' },
                    { tex: `${mg + fy}\\,\\text{N}`, feedback: '那是「斜向下壓」的情況；斜向上拉會減輕地面承受的壓力。' },
                    { tex: `${mg - Math.round(F * 0.8)}\\,\\text{N}`, feedback: '鉛直分力對應 sin 37° = 3/5，不是 cos 37° = 4/5。' },
                ],
                rng
            );
            return {
                id: `fbd-pull-${seq}`,
                type: 'mcq',
                category: 'normal_tension',
                categoryLabel: CATEGORY_LABEL.normal_tension,
                prompt: `質量 ${m} kg 的木塊置於水平面上，以 F = ${F} N（與水平夾 37° 斜向上）拉動，木塊仍在地面上滑行（g = 10 m/s²）。求地面正向力 N。`,
                promptTex: `N + F\\sin 37^\\circ = mg`,
                diagram: {
                    kind: 'flat',
                    forces: [
                        { role: 'weight', label: `W=${mg}N`, dir: 'down' },
                        { role: 'normal', label: `N=${N}N`, dir: 'up_short' },
                        { role: 'applied', label: `F=${F}N`, dir: 'up_right' },
                    ],
                },
                ...mcq,
                hint: '鉛直方向受力平衡：向上的 (N + F sin 37°) 等於向下的 mg。',
                stepsTex: [`N = mg - F\\sin 37^\\circ = ${mg} - ${F}\\times\\dfrac{3}{5} = ${N}\\,\\text{N}`],
            };
        }

        if (sub === 'angled_push') {
            const m = pick([4, 5, 6], rng);
            const F = pick([10, 20], rng);
            const mg = m * 10;
            const fy = Math.round(F * 0.6); // 37°
            const N = mg + fy;
            const mcq = buildChoices(
                { tex: `${N}\\,\\text{N}`, feedback: `正確！斜向下推多出一個向下的分力 F sin 37°，故 N = mg + F sin 37° = ${N} N。` },
                [
                    { tex: `${mg}\\,\\text{N}`, feedback: '有斜向下的推力壓住木塊，地面正向力會大於 mg。' },
                    { tex: `${mg - fy}\\,\\text{N}`, feedback: '斜向下壓會讓地面正向力變大，不是變小。' },
                    { tex: `${mg + Math.round(F * 0.8)}\\,\\text{N}`, feedback: '鉛直分力使用 sin 37° = 3/5，不是 cos 37° = 4/5。' },
                ],
                rng
            );
            return {
                id: `fbd-push-${seq}`,
                type: 'mcq',
                category: 'normal_tension',
                categoryLabel: CATEGORY_LABEL.normal_tension,
                prompt: `質量 ${m} kg 的木塊置於水平面上，以 F = ${F} N（與水平夾 37° 斜向下）推它（g = 10 m/s²）。求地面正向力 N。`,
                promptTex: `N = mg + F\\sin 37^\\circ`,
                diagram: {
                    kind: 'flat',
                    forces: [
                        { role: 'weight', label: `W=${mg}N`, dir: 'down' },
                        { role: 'normal', label: `N=${N}N`, dir: 'up' },
                        { role: 'applied', label: `F=${F}N`, dir: 'down_right' },
                    ],
                },
                ...mcq,
                hint: '鉛直方向平衡：向上的 N 必須同時撐住向下的 mg 與 F sin 37°。',
                stepsTex: [`N = mg + F\\sin 37^\\circ = ${mg} + ${F}\\times\\dfrac{3}{5} = ${N}\\,\\text{N}`],
            };
        }

        // stacked blocks
        const mA = pick([2, 3, 4], rng);
        const mB = pick([3, 5, 6], rng);
        const Nfloor = (mA + mB) * 10;
        const mcq = buildChoices(
            { tex: `${Nfloor}\\,\\text{N}`, feedback: `正確！地面同時承受 A 與 B 的總重量，N = (mA + mB)g = ${Nfloor} N。` },
            [
                { tex: `${mB * 10}\\,\\text{N}`, feedback: `這是只算下面 B 的重量，忘記上面還疊著質量 ${mA} kg 的木塊 A。` },
                { tex: `${mA * 10}\\,\\text{N}`, feedback: `${mA * 10} N 是 A 與 B 之間的正向力，不是地面承受的總正向力。` },
                { tex: `${Math.abs(mB - mA) * 10}\\,\\text{N}`, feedback: '疊塊要將兩者的重量相加而非相減。' },
                { tex: `${Nfloor + 20}\\,\\text{N}`, feedback: '把 A 和 B 合起來算總重：(mA + mB)g。' },
            ],
            rng
        );
        return {
            id: `fbd-stack-${seq}`,
            type: 'mcq',
            category: 'normal_tension',
            categoryLabel: CATEGORY_LABEL.normal_tension,
            prompt: `木塊 A（${mA} kg）疊在木塊 B（${mB} kg）上方，兩者靜止於水平地面上（g = 10 m/s²）。求「地面給木塊 B」的正向力 N。`,
            promptTex: `N_{\\text{地}\\to B} = (m_A + m_B)g`,
            diagram: {
                kind: 'stacked',
                mA, mB,
                forces: [
                    { role: 'weight', label: `W=${Nfloor}N`, dir: 'down' },
                    { role: 'normal', label: `N=${Nfloor}N`, dir: 'up' },
                ],
            },
            ...mcq,
            hint: '把 A 和 B 視為同一個整體系統，鉛直方向只有總重力與地面正向力。',
            stepsTex: [`N = (${mA} + ${mB}) \\times 10 = ${Nfloor}\\,\\text{N}`],
        };
    }

    function generateQuestion(category, rng, seq) {
        const rand = rng || Math.random;
        const idx = seq || 0;
        if (category === 'count_forces') return genCountForces(rand, idx);
        if (category === 'friction_dir') return genFrictionDir(rand, idx);
        if (category === 'action_reaction') return genActionReaction(rand, idx);
        if (category === 'normal_tension') return genNormalTension(rand, idx);
        return genCountForces(rand, idx);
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
        const cat = CATEGORIES.includes(mode) ? mode : 'count_forces';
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
            : (correct ? '答對了！' : '再對照一次自由體圖中的施力者與方向。');
        return { correct, message };
    }

    return {
        CATEGORIES,
        CATEGORY_LABEL,
        REVIEW_TOPICS,
        SANDBOX_SCENES,
        generateQuestion,
        generateRound,
        gradeChoice,
    };
})();
