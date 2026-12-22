/**
 * 🔬 LensLabKit — 真實光學桌的純物理（沒有任何 DOM、沒有 three.js）
 *
 * 這一支是「暗房光學桌」試作頁的物理層。它只做兩件事：
 *
 *   1. 把面板上的 u、f、type 交給 `OpticsKit.thinLensGeometry()`，取得
 *      v、M、像的性質與兩條作圖光線。**透鏡公式只有這一個家**，這一頁
 *      不另外寫一次 1/u + 1/v = 1/f，也不另外推一次兩條特殊光線。
 *
 *   2. 加上「屏幕成像」——這是舊的薄透鏡頁沒有的部分：
 *
 *        屏幕在 d 時，幾何像高   = −h·d/u        （負號＝倒立）
 *        模糊圈直徑             b = a·|d − v| / |v|
 *        對焦                   b = 0（d = v）
 *
 *      螢幕上的像不是另一張「模糊版圖片」，而是同一個 F 光源依 d/u
 *      縮放、對軸翻轉，再依 b 做模糊。v 和 d 是兩個不同的位置：v 是
 *      像的位置，d 是屏幕的位置；d = v 時像落在屏幕上。
 *
 * ==========================================================================
 * ⚠️ 符號約定與舊頁完全一致
 * ==========================================================================
 * 1/u + 1/v = 1/f；v > 0 實像（透鏡後）、v < 0 虛像（透鏡前）；
 * f > 0 凸透鏡、f < 0 凹透鏡；M = −v/u。
 *
 * ==========================================================================
 * ⚠️ 三個退化情形不是「很小的像」
 * ==========================================================================
 * u = f（凸透鏡）：v = ∞，出射光平行，屏幕上是**孔徑大小的均勻光斑**，
 * 不是一個巨大的模糊 F。b 取孔徑 a，強度固定，`mode = 'aperture'`。
 *
 * v < 0（虛像、凹透鏡）：屏幕永遠對不到焦；b 隨 d 單調增加，屏幕只會
 * 越來越暗、越來越散。`mode = 'glow'`，不要畫出清楚的 F。
 *
 * v 落在軌道外：屏幕再怎麼移都到不了像的位置。`imageOffRail` 為真，
 * 頁面要明說「像在屏幕範圍外」，不要讓學生以為自己不會調。
 *
 * ==========================================================================
 * ⚠️ 這個檔要能被 Node 直接讀進來
 * ==========================================================================
 * `verify-lens-lab.js` 用 `new Function(src + '\nreturn LensLabKit;')()`
 * 把這個檔抓進 Node，所以 IIFE 指派給 `var LensLabKit`，而且裡面不能
 * 碰 document / window / THREE。
 */

var LensLabKit = (function () {
    'use strict';

    // ======================================================================
    // 器材尺寸（公分；3D 場景也直接用公分，不再換第二把尺）
    // ======================================================================

    const RAIL_X0 = -34;
    const RAIL_X1 = 44;
    const AXIS_Y = 16;          // 主軸離桌面 16 cm
    const BENCH_Y0 = 0;
    const BENCH_Y1 = 32;
    // 光線的座標是「以主軸為 0」的 y-up；裁切範圍要換算回桌子。
    const RAY_Y0 = BENCH_Y0 - AXIS_Y;
    const RAY_Y1 = BENCH_Y1 - AXIS_Y;

    const OBJECT_H = 6;         // F 燈箱的高度（＝物高 h）
    const LENS_APERTURE = 14;   // 透鏡直徑（cm）
    const SCREEN_W = 20;        // 屏幕寬（cm）
    const SCREEN_H = 28;        // 屏幕高（cm）

    const FOCUS_TOL = 0.05;     // 清晰判據（cm），與 camera-projector 頁一致
    const U_MIN = 4;
    const U_MAX = 30;
    const D_MIN = 4;
    const D_MAX = 44;
    const F_MIN = 8;
    const F_MAX = 12;

    // ======================================================================
    // 小工具
    // ======================================================================

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    function num(v, fallback) {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
    }

    function finish(v) {
        return Math.round(v * 1e9) / 1e9;
    }

    /**
     * 從 p 沿 dir 走到工作區邊界，回傳第一個交點。
     * 只用來把 3D 光線裁在看得見的桌子裡，不影響物理。
     */
    function clipToBench(p, dir) {
        const eps = 1e-9;
        const ts = [];
        if (dir.x > eps) ts.push((RAIL_X1 - p.x) / dir.x);
        else if (dir.x < -eps) ts.push((RAIL_X0 - p.x) / dir.x);
        if (dir.y > eps) ts.push((RAY_Y1 - p.y) / dir.y);
        else if (dir.y < -eps) ts.push((RAY_Y0 - p.y) / dir.y);
        let t = Infinity;
        for (const s of ts) if (s > eps && s < t) t = s;
        if (!Number.isFinite(t)) t = 0;
        return { x: p.x + dir.x * t, y: p.y + dir.y * t };
    }

    function yUp(p) {
        return { x: p.x, y: -p.y };
    }

    // ======================================================================
    // 核心：面板 → 一份完整的狀態
    // ======================================================================

    /**
     * @param {object} o
     *   type        'convex' | 'concave'
     *   u           物距（cm，正數）
     *   f           焦距大小（cm，正數；凸負號由 type 決定）
     *   h           物高（cm，正數）
     *   d           屏幕位置（cm，從透鏡量起，正數）
     *   aperture    透鏡孔徑（cm，預設 14）
     */
    function stateFor(o) {
        o = o || {};
        const type = o.type === 'concave' ? 'concave' : 'convex';
        const u = clamp(num(o.u, 15), U_MIN, U_MAX);
        const f = clamp(num(o.f, 10), F_MIN, F_MAX);
        const h = clamp(num(o.h, OBJECT_H), 0.5, 20);
        const d = clamp(num(o.d, 36), D_MIN, D_MAX);
        const aperture = clamp(num(o.aperture, LENS_APERTURE), 1, 40);

        // ── 透鏡公式與兩條作圖光線：唯一來源 ────────────────────────────
        // scene 給得很大，`end` 不會是我們要的裁切點；下面另外 clipToBench。
        const g = OpticsKit.thinLensGeometry({
            type, u, f, h,
            lensX: 0, axisY: 0, cmPerUnit: 1,
            scene: { x0: -500, y0: -500, x1: 500, y1: 500 },
        });

        const infinite = !!g.infinite;
        const v = g.vSigned;
        const M = g.M;
        const hSigned = g.hSigned;
        const fSigned = g.fSigned;

        // ── 屏幕成像 ────────────────────────────────────────────────────
        // 屏幕在 d 時，主光線把物高 y 映到 −y·d/u。所以屏幕上的圖形
        // 縮放是 −d/u（負號＝倒立），和透鏡公式的 M = −v/u 在 d = v
        // 時剛好相等。這個負號是「屏幕上的像是倒的」的來源。
        const screenScale = -d / u;
        const screenImageHeight = Math.abs(screenScale) * h;
        const screenImageTopY = -screenImageHeight;

        let blur;
        if (infinite) {
            // 出射光平行：同一個物點在屏幕上是一個孔徑大小的光斑，
            // 不是無限大，也不是 0。這是 u = f 正確的極限。
            blur = aperture;
        } else {
            blur = aperture * Math.abs(d - v) / Math.abs(v);
        }

        const focused = !infinite && g.real && blur <= FOCUS_TOL;

        // 能量守恆的簡化版：同一個物點的光攤在直徑 ~b 的圓上，峰值
        // 亮度約 (a/(a+b))²。設下限是為了可讀性——卡片上的 b 才是真值。
        const intensity = infinite
            ? 0.22
            : clamp(Math.pow(aperture / (aperture + blur), 2), 0.06, 1);

        const virtual = !infinite && v < 0;
        const virtualScale = infinite ? null : Math.abs(M);
        const virtualHeight = infinite ? null : Math.abs(M) * h;
        const imageOffRail = !infinite && (v < RAIL_X0 || v > RAIL_X1);
        const clipped = !infinite && screenImageHeight > SCREEN_H;

        // ── 兩條作圖光線：把 OpticsKit 的 y-down 轉成 y-up ─────────────
        const rays = (g.rays || []).map(function (r) {
            const A = yUp(r.objectPoint);
            const B = yUp(r.lensPoint);
            const dir = { x: r.outDir.x, y: -r.outDir.y };
            let end = clipToBench(B, dir);

            // 屏幕是不透明的：光線走到 x = d 就停下來，不要穿過屏幕再
            // 打到後面的軌道。只有真的打在屏幕高度內（以主軸為 0 的
            // y-up：−AXIS_Y … SCREEN_H−AXIS_Y）才算被擋住；從屏幕上方
            // 或下方擦過去的光線仍然繼續走。
            if (dir.x > 1e-9 && end.x > d + 1e-9) {
                const t = (d - B.x) / dir.x;
                if (t > 1e-9) {
                    const yAt = B.y + dir.y * t;
                    if (yAt >= -AXIS_Y && yAt <= SCREEN_H - AXIS_Y) {
                        end = { x: d, y: yAt };
                    }
                }
            }

            const ext = r.virtualExtension ? {
                a: yUp(r.virtualExtension.a),
                b: yUp(r.virtualExtension.b),
            } : null;
            return {
                tag: r.tag,
                objectPoint: A,
                lensPoint: B,
                end,
                outDir: dir,
                virtualExtension: ext,
                incidentLen: r.incidentLen,
                outLen: r.outLen,
                totalLen: r.totalLen,
            };
        });

        return {
            type, u, f, h, d, aperture,
            fSigned, v, M, hSigned,
            infinite, real: g.real, upright: g.upright,
            nature: g.nature, sizeWord: g.sizeWord,
            F: { x: g.F.x, y: 0 },
            Fp: { x: g.Fp.x, y: 0 },
            O: { x: 0, y: 0 },
            object: { base: { x: -u, y: 0 }, top: { x: -u, y: h } },
            image: infinite ? null : {
                base: { x: v, y: 0 },
                top: { x: v, y: hSigned },
            },
            rays,
            screenScale,
            screenImageHeight,
            screenImageTopY,
            blur,
            focused,
            intensity,
            virtual,
            virtualScale,
            virtualHeight,
            imageOffRail,
            clipped,
            focusTol: FOCUS_TOL,
            // 給 HUD 的顯示用
            screenMode: infinite ? 'aperture' : (g.real ? 'image' : 'glow'),
            dNearV: !infinite && Math.abs(d - v) <= FOCUS_TOL * 8,
        };
    }

    // ======================================================================
    // 屏幕貼圖要怎麼畫（純參數，不碰 canvas）
    // ======================================================================

    /**
     * 回傳螢幕貼圖的幾何參數。頁面照這組畫，不在頁面另外算一次。
     *
     * mode:
     *   'image'     — 實像；畫 F，依 b 模糊，依 rotate 翻轉
     *   'glow'      — 虛像／凹透鏡；只畫柔和光斑，不畫清楚的 F
     *   'aperture'  — u = f；孔徑大小的均勻光斑，不成像
     */
    function screenProjection(st) {
        const mode = st.screenMode;
        // 只有實像、而且模糊沒有大到把 F 完全吃掉時，才畫形狀。
        // 這個門檻是「還看得出來是 F」的實用值，不是物理判據。
        const showShape = mode === 'image' && st.blur < st.h * 1.5;
        return {
            mode,
            showShape,
            scale: Math.abs(st.screenScale),
            rotate: Math.PI,          // 實像是對軸翻轉（180°）
            blurCm: st.blur,
            blurFrac: st.blur / SCREEN_H,
            alpha: st.intensity,
            imageHeightCm: st.screenImageHeight,
            clipped: st.clipped,
        };
    }

    // ======================================================================
    // 清晰度（0–1）：尺要跟著「像有多大」走，b 相對像高才是學生眼睛
    // 看到的模糊程度。用孔徑當尺的話，b = 2.8 cm 會顯示 88%，而畫面上
    // 的 F 其實已經糊成一團——儀表和畫面互相打臉。
    // ======================================================================

    function focusQuality(st) {
        if (!st || st.infinite || st.virtual) return 0;
        const hImg = Math.max(1, st.screenImageHeight);
        return clamp(1 - st.blur / (0.3 * hImg), 0, 1);
    }

    // ======================================================================
    // 3D 相機與 2D 示意圖的 fit（兩邊都有自己的守門員）
    // ======================================================================

    // 相機中心略偏軌道右側：右邊那 194px 的器材面板是浮層，不能讓
    // 屏幕鑽到它底下。target x=12 時，屏幕（d=36）在 1600px 下約
    // x=1200–1366，面板從 1384 開始；1100px 下屏幕 825–940，面板 884。
    // 桌子左右端仍然都在視野內（最遠的 -34 距 target 46）。
    const CAM_TARGET = { x: 12, y: AXIS_Y, z: 0 };
    const CAM_DIR = { x: 0.06, y: 0.20, z: 1 };   // 從 target 指向相機
    const CAM_DIST = 140;

    function cameraFit(aspect, liftFrac) {
        aspect = Math.max(0.2, num(aspect, 1.68));
        // 先讓桌子（含左右兩端與刻度）一定進畫面；窄畫面時把視野
        // 往上下長，而不是把桌子切掉。
        const benchW = 96;
        const benchH = 38;
        let viewH = 42;
        let viewW = viewH * aspect;
        if (viewW < benchW) {
            viewW = benchW;
            viewH = viewW / aspect;
        }
        if (viewH < benchH) {
            viewH = benchH;
            viewW = viewH * aspect;
        }
        // 矮視窗時左下角會有固定的讀數面板，它壓在軌道正面的尺上。
        // `liftFrac` 把整個視錐往下搬（以視野高度為單位），畫面裡的
        // 桌子就往上抬同樣的比例——抬多少由頁面量「尺被面板蓋掉幾
        // 像素」決定，不是寫死的。合法範圍 0–0.3，超過就會把桌子上緣
        // 推出畫布。
        const lift = viewH * clamp(num(liftFrac, 0), 0, 0.3);
        const len = Math.hypot(CAM_DIR.x, CAM_DIR.y, CAM_DIR.z);
        return {
            left: -viewW / 2,
            right: viewW / 2,
            top: viewH / 2 - lift,
            bottom: -viewH / 2 - lift,
            viewW, viewH, lift,
            target: { x: CAM_TARGET.x, y: CAM_TARGET.y, z: CAM_TARGET.z },
            position: {
                x: CAM_TARGET.x + CAM_DIR.x / len * CAM_DIST,
                y: CAM_TARGET.y + CAM_DIR.y / len * CAM_DIST,
                z: CAM_TARGET.z + CAM_DIR.z / len * CAM_DIST,
            },
        };
    }

    /**
     * 2D 示意圖的 fit：世界 x ∈ [RAIL_X0, RAIL_X1]、y ∈ [0, BENCH_Y1]。
     * 回傳 canvas 像素座標的轉換；頁面用它畫，驗證器用它量。
     *
     * `schematicFitArea` 是給「畫布上已經有浮層」的版本：指定一個矩形
     * （canvas 像素），整張示意圖塞進去。示意圖模式和 fallback 都用它，
     * 才不會讓光源或屏幕鑽到任務卡／讀數面板底下。
     */
    function schematicFitArea(w, h, area) {
        area = area || { x0: 0, y0: 0, x1: w, y1: h };
        const aw = Math.max(1, area.x1 - area.x0);
        const ah = Math.max(1, area.y1 - area.y0);
        const worldW = RAIL_X1 - RAIL_X0;
        const worldH = BENCH_Y1 - BENCH_Y0;
        const scale = Math.min(aw / worldW, ah / worldH);
        const left = area.x0 + (aw - worldW * scale) / 2;
        const top = area.y0 + (ah - worldH * scale) / 2;
        return {
            scale, left, top, worldW, worldH,
            x: function (x) { return left + (x - RAIL_X0) * scale; },
            y: function (y) { return top + (BENCH_Y1 - y) * scale; },
        };
    }

    function schematicFit(w, h, pad) {
        pad = pad == null ? 22 : pad;
        return schematicFitArea(w, h, { x0: pad, y0: pad, x1: w - pad, y1: h - pad });
    }

    // ======================================================================
    // 筆記本
    // ======================================================================

    /**
     * 一列實驗紀錄。`measuredV` 是學生實際找到的屏幕位置 d；`v` 是
     * 公式給的像距。兩者在對焦時應該相等（誤差在 FOCUS_TOL 內）。
     */
    function notebookRow(st) {
        const v = st.infinite ? null : st.v;
        return {
            type: st.type,
            u: st.u,
            d: st.d,
            v,
            M: st.infinite ? null : st.M,
            hImg: st.infinite ? null : Math.abs(st.M) * st.h,
            measuredSum: st.infinite ? null : 1 / st.u + 1 / st.d,
            sum: st.infinite ? null : 1 / st.u + 1 / v,
            invF: 1 / st.fSigned,
            focused: st.focused,
            virtual: st.virtual,
            infinite: st.infinite,
            label: st.infinite ? '不成像'
                 : (st.virtual ? (st.type === 'convex' ? '正立放大虛像' : '正立縮小虛像')
                               : '倒立實像'),
        };
    }

    // ======================================================================
    // 匯出
    // ======================================================================

    return {
        RAIL_X0, RAIL_X1, AXIS_Y, BENCH_Y0, BENCH_Y1, RAY_Y0, RAY_Y1,
        OBJECT_H, LENS_APERTURE, SCREEN_W, SCREEN_H,
        FOCUS_TOL, U_MIN, U_MAX, D_MIN, D_MAX, F_MIN, F_MAX,
        stateFor, screenProjection, focusQuality, cameraFit, schematicFit, schematicFitArea, notebookRow,
        clipToBench,
        finish,
    };
})();
