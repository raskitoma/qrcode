(() => {
    const i18n = window.I18N;
    if (!i18n) return;

    i18n.register({
        en: {
            reader_subtitle: 'Point the camera at a code or upload an image.',
            reader_switch_camera: 'Switch camera',
            reader_torch: 'Flashlight',
            reader_or: 'or',
            reader_upload: 'Upload image with code…',
            reader_detected: 'Code detected',
            reader_value_label: 'Scanned value',
            reader_copy: 'Copy',
            reader_copy_value: 'Copy scanned value',
            reader_copied: 'Copied',
            reader_copy_failed: 'Copy failed',
            reader_open: 'Open',
            reader_again: 'Scan another',
            reader_recent: 'Recent',
            reader_empty_title: 'No code scanned yet',
            reader_empty_desc: 'Point the camera at a QR or barcode, or upload an image.',
            reader_status_idle: 'Camera off',
            reader_status_loading: 'Starting camera…',
            reader_status_scanning: 'Looking for code…',
            reader_status_detected: 'Code detected',
            reader_status_unavailable: 'Camera unavailable',
            reader_status_decoding: 'Reading image…',
            reader_err_denied: 'Camera permission was denied. Allow access in your browser or upload an image below.',
            reader_err_not_found: 'No camera was found on this device. You can still upload an image below.',
            reader_err_unsupported: 'Camera access is not supported here. You can still upload an image below.',
            reader_err_camera: 'Could not start the camera. You can still upload an image below.',
            reader_err_not_code: 'No QR or barcode was found in that image.',
            reader_err_image: 'Could not read that file as an image.',
            reader_err_engine: 'Could not load the barcode reader engine.',
            reader_today: 'Today',
            reader_yesterday: 'Yesterday',
            reader_src_environment: 'rear camera',
            reader_src_user: 'front camera',
            reader_src_upload: 'uploaded image'
        },
        es: {
            reader_subtitle: 'Apunta la cámara a un código o sube una imagen.',
            reader_switch_camera: 'Cambiar cámara',
            reader_torch: 'Linterna',
            reader_or: 'o',
            reader_upload: 'Subir imagen con código…',
            reader_detected: 'Código detectado',
            reader_value_label: 'Valor escaneado',
            reader_copy: 'Copiar',
            reader_copy_value: 'Copiar valor escaneado',
            reader_copied: 'Copiado',
            reader_copy_failed: 'No se pudo copiar',
            reader_open: 'Abrir',
            reader_again: 'Escanear otro',
            reader_recent: 'Recientes',
            reader_empty_title: 'Aún no hay código escaneado',
            reader_empty_desc: 'Apunta la cámara a un QR o código de barras, o sube una imagen.',
            reader_status_idle: 'Cámara apagada',
            reader_status_loading: 'Iniciando cámara…',
            reader_status_scanning: 'Buscando código…',
            reader_status_detected: 'Código detectado',
            reader_status_unavailable: 'Cámara no disponible',
            reader_status_decoding: 'Leyendo imagen…',
            reader_err_denied: 'Se denegó el permiso de cámara. Permite el acceso en tu navegador o sube una imagen abajo.',
            reader_err_not_found: 'No se encontró ninguna cámara en este dispositivo. Aún puedes subir una imagen abajo.',
            reader_err_unsupported: 'El acceso a la cámara no es compatible aquí. Aún puedes subir una imagen abajo.',
            reader_err_camera: 'No se pudo iniciar la cámara. Aún puedes subir una imagen abajo.',
            reader_err_not_code: 'No se encontró ningún QR ni código de barras en esa imagen.',
            reader_err_image: 'No se pudo leer ese archivo como imagen.',
            reader_err_engine: 'No se pudo cargar el motor de lectura.',
            reader_today: 'Hoy',
            reader_yesterday: 'Ayer',
            reader_src_environment: 'cámara trasera',
            reader_src_user: 'cámara frontal',
            reader_src_upload: 'imagen subida'
        }
    });

    const HISTORY_KEY = 'scanHistory';
    const HISTORY_LIMIT = 10;
    const SCAN_INTERVAL_MS = 250;
    const DETECTION_HOLD_MS = 3000;
    const DUPLICATE_SUPPRESS_MS = 3000;
    const MAX_SCAN_DIMENSION = 1280;
    const VENDOR_BASE = '/vendor/zxing-wasm/';
    const CAMERA_READ_OPTIONS = { tryHarder: true };
    const UPLOAD_READ_OPTIONS = { tryHarder: true, maxNumberOfSymbols: 2 };

    const FORMAT_LABELS = {
        QRCode: 'QR Code',
        MicroQRCode: 'Micro QR',
        RMQRCode: 'rMQR',
        Code128: 'Code 128',
        Code39: 'Code 39',
        Code93: 'Code 93',
        DataMatrix: 'Data Matrix',
        DataBar: 'GS1 DataBar',
        DataBarExpanded: 'GS1 DataBar',
        DataBarLimited: 'GS1 DataBar',
        MaxiCode: 'MaxiCode',
        PDF417: 'PDF417',
        Aztec: 'Aztec',
        Codabar: 'Codabar',
        'EAN-13': 'EAN-13',
        'EAN-8': 'EAN-8',
        'UPC-A': 'UPC-A',
        'UPC-E': 'UPC-E',
        ITF: 'ITF'
    };

    const panel = document.getElementById('panel-lector');
    if (!panel) return;

    const viewfinder = document.getElementById('reader-viewfinder');
    const guide = viewfinder.querySelector('.vf-frame');
    const video = document.getElementById('reader-video');
    const capture = document.getElementById('reader-capture');
    const captureImage = document.getElementById('reader-capture-image');
    const captureOutline = document.getElementById('reader-capture-outline');
    const capturePolygon = captureOutline.querySelector('polygon');
    const statusText = document.getElementById('reader-status-text');
    const switchCameraBtn = document.getElementById('reader-switch-camera');
    const torchBtn = document.getElementById('reader-torch');
    const readout = document.getElementById('reader-readout');
    const lastValueEl = document.getElementById('reader-last-value');
    const readoutCopyBtn = document.getElementById('reader-readout-copy');
    const messageEl = document.getElementById('reader-message');
    const dropZone = document.getElementById('reader-drop-zone');
    const fileInput = document.getElementById('reader-file');
    const emptyEl = document.getElementById('reader-empty');
    const resultEl = document.getElementById('reader-result');
    const formatEl = document.getElementById('reader-format');
    const valueEl = document.getElementById('reader-value');
    const metaEl = document.getElementById('reader-meta');
    const copyBtn = document.getElementById('reader-copy');
    const copyLabel = document.getElementById('reader-copy-label');
    const copyStatus = document.getElementById('reader-copy-status');
    const openLink = document.getElementById('reader-open');
    const againBtn = document.getElementById('reader-again');
    const historyWrap = document.getElementById('reader-history');
    const historyList = document.getElementById('reader-history-list');

    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

    let zxingPromise = null;
    let isModeActive = false;
    let stream = null;
    let videoTrack = null;
    let cameraFacing = 'environment';
    let cameraId = '';
    let cameraInputs = [];
    let torchOn = false;
    let scanTimer = null;
    let isDecodingFrame = false;
    let cameraSession = 0;
    let pendingUpload = null;
    let detectedValue = null;
    let detectionTimer = null;
    let cameraHoldStartedAt = null;
    const cameraSightings = new Map();
    let audioContext = null;

    let statusKey = 'reader_status_idle';
    let statusState = 'idle';
    let messageKey = null;
    let messageKind = 'error';

    let history = loadHistory();
    let activeEntry = null;

    let copyTimer = null;
    let copyState = null;
    let readoutCopyTimer = null;
    let lastLiveMessage = '';

    async function unlockAudio() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        try {
            audioContext ??= new AudioContext();
            if (audioContext.state !== 'running') await audioContext.resume();
        } catch {
            // Audio is optional when playback is unavailable.
        }
    }

    async function playSuccessSound() {
        if (!audioContext) return;
        await unlockAudio();
        if (audioContext.state !== 'running') return;

        const now = audioContext.currentTime;
        for (const [frequency, delay] of [[660, 0], [880, 0.08]]) {
            const start = now + delay;
            const end = start + 0.11;
            const tone = audioContext.createOscillator();
            const gain = audioContext.createGain();
            tone.type = 'sine';
            tone.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.14, start + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, end);
            tone.connect(gain);
            gain.connect(audioContext.destination);
            tone.onended = () => {
                tone.disconnect();
                gain.disconnect();
            };
            tone.start(start);
            tone.stop(end);
        }
    }

    window.readerBeep = playSuccessSound;
    for (const gesture of ['pointerdown', 'click', 'touchend', 'keydown']) {
        document.addEventListener(gesture, unlockAudio, { capture: true, passive: true });
    }

    function loadZXing() {
        if (zxingPromise) return zxingPromise;
        zxingPromise = new Promise((resolve, reject) => {
            function initModule() {
                const api = window.ZXingWASM;
                if (!api || typeof api.readBarcodes !== 'function') {
                    reject(new Error('ZXingWASM API unavailable'));
                    return;
                }
                if (typeof api.prepareZXingModule === 'function') {
                    api.prepareZXingModule({
                        overrides: {
                            locateFile(path, prefix) {
                                if (path.endsWith('.wasm')) {
                                    return VENDOR_BASE + path;
                                }
                                return prefix + path;
                            }
                        },
                        fireImmediately: true
                    }).then(() => resolve(api), reject);
                } else {
                    resolve(api);
                }
            }

            if (window.ZXingWASM) {
                initModule();
                return;
            }

            const script = document.createElement('script');
            script.src = VENDOR_BASE + 'index.js';
            script.async = true;
            script.onload = initModule;
            script.onerror = () => reject(new Error('Failed to load zxing-wasm script'));
            document.head.append(script);
        }).catch(err => {
            zxingPromise = null;
            throw err;
        });
        return zxingPromise;
    }

    function formatLabel(raw) {
        if (!raw) return 'Code';
        return FORMAT_LABELS[raw] || raw;
    }

    function toSafeHttpUrl(text) {
        if (!text || typeof text !== 'string') return null;
        const trimmed = text.trim();
        if (!trimmed) return null;
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch {
            // Not a valid absolute URL.
        }
        return null;
    }

    function loadHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            return parsed
                .filter(item => item && typeof item.value === 'string' && typeof item.format === 'string')
                .slice(0, HISTORY_LIMIT);
        } catch {
            return [];
        }
    }

    function saveHistory() {
        try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, HISTORY_LIMIT)));
        } catch {
            // Ignore storage quota or private-mode errors.
        }
    }

    function setStatus(key, state) {
        statusKey = key;
        statusState = state;
        renderStatus();
    }

    function renderStatus() {
        const showDecoding = pendingUpload && statusState !== 'scanning' && statusState !== 'detected';
        const state = showDecoding ? 'loading' : statusState;
        viewfinder.dataset.state = state;
        viewfinder.classList.toggle('is-scanning', state === 'scanning');
        statusText.textContent = detectedValue ?? i18n.t(showDecoding ? 'reader_status_decoding' : statusKey);
        statusText.title = detectedValue ?? '';
    }

    function clearCapture() {
        clearTimeout(detectionTimer);
        detectionTimer = null;
        if (cameraHoldStartedAt !== null) {
            // Time spent showing the capture does not count as time away from a code.
            const holdDuration = performance.now() - cameraHoldStartedAt;
            for (const [value, seenAt] of cameraSightings) {
                cameraSightings.set(value, seenAt + holdDuration);
            }
            cameraHoldStartedAt = null;
        }
        detectedValue = null;
        capture.hidden = true;
        captureImage.width = captureImage.height = 0;
        capturePolygon.removeAttribute('points');
    }

    function positionPoints(hit) {
        const points = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'].map(key => hit.position?.[key]);
        return points.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.y))
            ? points
            : [];
    }

    function showDetection(hit, sourceImage, source, points = positionPoints(hit)) {
        clearTimeout(detectionTimer);
        const { width, height } = sourceImage;
        if (sourceImage !== captureImage) {
            captureImage.width = width;
            captureImage.height = height;
            captureImage.getContext('2d').drawImage(sourceImage, 0, 0);
        }

        const fromCamera = source !== 'upload';
        capture.classList.toggle('is-camera', fromCamera);
        // Center the outline with the same cover or contain scaling as the frozen image.
        captureOutline.setAttribute('preserveAspectRatio', fromCamera ? 'xMidYMid slice' : 'xMidYMid meet');
        captureOutline.setAttribute('viewBox', `0 0 ${width} ${height}`);
        capturePolygon.setAttribute('points', points.map(({ x, y }) => `${x},${y}`).join(' '));

        detectedValue = hit.text;
        if (source === 'upload') stopCamera();
        capture.hidden = false;
        setStatus('reader_status_detected', 'detected');
        setMessage(null);
        lastValueEl.textContent = hit.text;
        readout.hidden = false;
        clearTimeout(readoutCopyTimer);
        readoutCopyBtn.removeAttribute('data-copied');
        recordDetection(hit.text, hit.format, source);
        window.readerBeep();

        cameraHoldStartedAt = fromCamera ? performance.now() : null;
        detectionTimer = setTimeout(() => {
            clearCapture();
            if (fromCamera) {
                if (videoTrack?.readyState === 'live') {
                    setStatus('reader_status_scanning', 'scanning');
                    scheduleNextFrame(cameraSession);
                    return;
                }
                if (!stream && !document.hidden) {
                    startCamera();
                    return;
                }
            }
            setStatus('reader_status_idle', 'idle');
        }, DETECTION_HOLD_MS);
    }

    function setMessage(key, kind = 'error') {
        messageKey = key;
        messageKind = kind;
        if (!key) {
            messageEl.hidden = true;
            messageEl.textContent = '';
            messageEl.classList.remove('hint-error', 'hint-ok');
            return;
        }
        messageEl.hidden = false;
        messageEl.classList.toggle('hint-error', kind === 'error');
        messageEl.classList.toggle('hint-ok', kind === 'ok');
        messageEl.textContent = i18n.t(key);
    }

    function formatTimeOnly(ts) {
        const d = new Date(ts);
        const locale = i18n.lang === 'es' ? 'es' : 'en';
        try {
            return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
        } catch {
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
    }

    function formatMeta(entry) {
        const d = new Date(entry.timestamp);
        const now = new Date();
        const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startYesterday = startToday - 86400000;
        const entryDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

        const timeStr = formatTimeOnly(entry.timestamp);
        let dayPart;
        if (entryDay === startToday) {
            dayPart = `${i18n.t('reader_today')}, ${timeStr}`;
        } else if (entryDay === startYesterday) {
            dayPart = `${i18n.t('reader_yesterday')}, ${timeStr}`;
        } else {
            const locale = i18n.lang === 'es' ? 'es' : 'en';
            const dateStr = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
            dayPart = `${dateStr}, ${timeStr}`;
        }

        const sourceKey = entry.source === 'user'
            ? 'reader_src_user'
            : entry.source === 'environment'
                ? 'reader_src_environment'
                : 'reader_src_upload';

        return `${dayPart} · ${i18n.t(sourceKey)}`;
    }

    function renderResult() {
        if (!activeEntry) {
            emptyEl.hidden = false;
            resultEl.hidden = true;
            return;
        }
        emptyEl.hidden = true;
        resultEl.hidden = false;

        formatEl.textContent = formatLabel(activeEntry.format);
        valueEl.textContent = activeEntry.value;
        metaEl.textContent = formatMeta(activeEntry);

        const safeUrl = toSafeHttpUrl(activeEntry.value);
        if (safeUrl) {
            openLink.href = safeUrl;
            openLink.hidden = false;
        } else {
            openLink.hidden = true;
            openLink.removeAttribute('href');
        }
    }

    function renderHistory() {
        historyList.replaceChildren();
        if (!history.length) {
            historyWrap.hidden = true;
            return;
        }
        historyWrap.hidden = false;

        for (const entry of history) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'hist-item';
            item.setAttribute('role', 'listitem');
            if (activeEntry && activeEntry.id === entry.id) {
                item.classList.add('is-selected');
            }

            const fmtSpan = document.createElement('span');
            fmtSpan.className = 'hist-fmt';
            fmtSpan.textContent = formatLabel(entry.format);

            const valSpan = document.createElement('span');
            valSpan.className = 'hist-val';
            valSpan.textContent = entry.value;

            const timeSpan = document.createElement('span');
            timeSpan.className = 'hist-time';
            timeSpan.textContent = formatTimeOnly(entry.timestamp);

            item.append(fmtSpan, valSpan, timeSpan);
            item.addEventListener('click', () => {
                activeEntry = entry;
                renderResult();
                renderHistory();
            });
            historyList.append(item);
        }
    }

    function recordDetection(value, format, source) {
        const now = Date.now();
        const entry = {
            id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
            value,
            format: format || 'Code',
            timestamp: now,
            source
        };

        if (history.length && history[0].value === entry.value && history[0].format === entry.format) {
            history[0] = entry;
        } else {
            history = [entry, ...history].slice(0, HISTORY_LIMIT);
        }
        saveHistory();
        activeEntry = entry;
        renderResult();
        renderHistory();
    }

    function resetTorchUI() {
        torchOn = false;
        torchBtn.hidden = true;
        torchBtn.disabled = false;
        torchBtn.setAttribute('aria-pressed', 'false');
    }

    function stopCamera() {
        cameraSession += 1;
        clearTimeout(scanTimer);
        scanTimer = null;
        isDecodingFrame = false;

        if (stream) {
            for (const track of stream.getTracks()) {
                try {
                    track.stop();
                } catch {
                    // Ignore stop errors.
                }
            }
            stream = null;
        }
        videoTrack = null;
        video.pause();
        video.srcObject = null;
        viewfinder.classList.remove('is-active');
        switchCameraBtn.hidden = true;
        resetTorchUI();
        if (detectedValue === null) setStatus('reader_status_idle', 'idle');
    }

    async function requestCameraStream(deviceId, facingMode) {
        const camera = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facingMode } };
        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({
                video: { ...camera, width: { ideal: 1920 }, height: { ideal: 1080 } },
                audio: false
            });
            return { mediaStream, deviceId };
        } catch (err) {
            const overconstrained = err?.name === 'OverconstrainedError' || err?.name === 'ConstraintNotSatisfiedError';
            if (deviceId && (overconstrained || err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError')) {
                return requestCameraStream('', facingMode);
            }
            if (overconstrained) {
                const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                return { mediaStream, deviceId: '' };
            }
            throw err;
        }
    }

    async function updateCameraInputs(session) {
        let devices = [];
        try {
            devices = await navigator.mediaDevices.enumerateDevices();
        } catch {
            // Camera enumeration may be unavailable even with a working video stream.
        }
        if (session !== cameraSession) return;
        cameraInputs = devices.filter(device => device.kind === 'videoinput');
        switchCameraBtn.hidden = cameraInputs.length < 2;
    }

    async function startCamera() {
        if (!isModeActive || document.hidden) return;
        clearCapture();
        stopCamera();
        const session = cameraSession;
        setMessage(null);

        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
            setStatus('reader_status_unavailable', 'error');
            setMessage('reader_err_unsupported', 'error');
            return;
        }

        setStatus('reader_status_loading', 'loading');

        let requested;
        try {
            requested = await requestCameraStream(cameraId, cameraFacing);
        } catch (err) {
            if (session !== cameraSession) return;
            setStatus('reader_status_unavailable', 'error');
            if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError')) {
                setMessage('reader_err_denied', 'error');
            } else if (err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
                setMessage('reader_err_not_found', 'error');
            } else {
                setMessage('reader_err_camera', 'error');
            }
            return;
        }

        const { mediaStream, deviceId } = requested;
        if (session !== cameraSession || !isModeActive || document.hidden) {
            for (const track of mediaStream.getTracks()) track.stop();
            return;
        }

        stream = mediaStream;
        videoTrack = stream.getVideoTracks()[0] || null;
        const settings = videoTrack?.getSettings?.();
        cameraId = settings?.deviceId || deviceId;
        if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
            cameraFacing = settings.facingMode;
        }
        video.srcObject = stream;

        try {
            await video.play();
        } catch {
            // Autoplay might still succeed once metadata loads.
        }

        if (session !== cameraSession) return;

        viewfinder.classList.add('is-active');
        updateCameraInputs(session);

        try {
            torchBtn.hidden = videoTrack?.getCapabilities?.()?.torch !== true;
        } catch {
            resetTorchUI();
        }

        try {
            await loadZXing();
        } catch {
            if (session !== cameraSession) return;
            setStatus('reader_status_unavailable', 'error');
            setMessage('reader_err_engine', 'error');
            return;
        }

        if (session !== cameraSession) return;

        setStatus('reader_status_scanning', 'scanning');
        scheduleNextFrame(session);
    }

    function scheduleNextFrame(session) {
        if (session !== cameraSession || !isModeActive || document.hidden || detectedValue !== null) return;
        clearTimeout(scanTimer);
        scanTimer = setTimeout(() => scanFrame(session), SCAN_INTERVAL_MS);
    }

    function selectHit(results, aimX, aimY) {
        if (!Array.isArray(results)) return;

        let hit;
        let hitCrossesLine = false;
        let hitDistance = Infinity;
        for (const result of results) {
            if (!result || result.isValid === false || !result.text) continue;

            const points = positionPoints(result);
            if (!points.length) {
                hit ??= result;
                continue;
            }
            const xs = points.map(point => point.x);
            const ys = points.map(point => point.y);
            const top = Math.min(...ys);
            const bottom = Math.max(...ys);
            const crossesLine = top <= aimY && bottom >= aimY;
            const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
            const centerY = (top + bottom) / 2;
            const distance = Math.hypot(centerX - aimX, centerY - aimY);
            if (crossesLine === hitCrossesLine ? distance < hitDistance : crossesLine) {
                hit = result;
                hitCrossesLine = crossesLine;
                hitDistance = distance;
            }
        }
        return hit;
    }

    function isNewCameraHit(hit, results) {
        const now = performance.now();
        for (const [value, seenAt] of cameraSightings) {
            if (now - seenAt >= DUPLICATE_SUPPRESS_MS) cameraSightings.delete(value);
        }

        const isNew = !cameraSightings.has(hit.text);
        for (const result of results) {
            if (result && result.isValid !== false && cameraSightings.has(result.text)) {
                cameraSightings.set(result.text, now);
            }
        }
        cameraSightings.set(hit.text, now);
        return isNew;
    }

    function cameraCrop() {
        const display = video.getBoundingClientRect();
        const brackets = guide.getBoundingClientRect();
        const { videoWidth, videoHeight } = video;
        const scale = Math.max(display.width / videoWidth, display.height / videoHeight);
        // Find the source pixels behind the brackets in the centered cover view.
        const offsetX = (videoWidth * scale - display.width) / 2;
        const offsetY = (videoHeight * scale - display.height) / 2;
        const x = Math.max(0, (brackets.left - display.left + offsetX) / scale);
        const y = Math.max(0, (brackets.top - display.top + offsetY) / scale);
        const right = Math.min(videoWidth, (brackets.right - display.left + offsetX) / scale);
        const bottom = Math.min(videoHeight, (brackets.bottom - display.top + offsetY) / scale);
        return { x, y, width: right - x, height: bottom - y };
    }

    async function scanFrame(session) {
        if (session !== cameraSession || !isModeActive || document.hidden || detectedValue !== null) return;
        if (isDecodingFrame || pendingUpload) {
            scheduleNextFrame(session);
            return;
        }

        if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
            scheduleNextFrame(session);
            return;
        }

        const crop = cameraCrop();
        if (!(crop.width > 0 && crop.height > 0)) {
            scheduleNextFrame(session);
            return;
        }

        isDecodingFrame = true;
        try {
            const scale = Math.min(1, MAX_SCAN_DIMENSION / Math.max(crop.width, crop.height));
            const width = Math.max(1, Math.round(crop.width * scale));
            const height = Math.max(1, Math.round(crop.height * scale));
            if (scanCanvas.width !== width || scanCanvas.height !== height) {
                scanCanvas.width = width;
                scanCanvas.height = height;
            }
            // Snapshot the video once so the frozen view and decoder use the same frame.
            if (captureImage.width !== video.videoWidth || captureImage.height !== video.videoHeight) {
                captureImage.width = video.videoWidth;
                captureImage.height = video.videoHeight;
            }
            captureImage.getContext('2d').drawImage(video, 0, 0);
            scanCtx.drawImage(captureImage, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
            const imageData = scanCtx.getImageData(0, 0, width, height);

            const api = await loadZXing();
            const results = await api.readBarcodes(imageData, CAMERA_READ_OPTIONS);

            if (session !== cameraSession || !isModeActive) return;

            if (!pendingUpload) {
                // The center of the cover view is also the center of the source frame.
                const aimX = (captureImage.width / 2 - crop.x) * width / crop.width;
                const aimY = (captureImage.height / 2 - crop.y) * height / crop.height;
                const hit = selectHit(results, aimX, aimY);
                if (hit && isNewCameraHit(hit, results)) {
                    const points = positionPoints(hit).map(({ x, y }) => ({
                        x: crop.x + x * crop.width / width,
                        y: crop.y + y * crop.height / height
                    }));
                    showDetection(hit, captureImage, cameraFacing, points);
                    return;
                }
            }
        } catch {
            // Ignore transient frame decode failures and continue scanning.
        } finally {
            if (session === cameraSession) isDecodingFrame = false;
        }

        scheduleNextFrame(session);
    }

    function rasterizeImageFile(file) {
        return new Promise((resolve, reject) => {
            const objectUrl = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                try {
                    const width = img.naturalWidth || img.width;
                    const height = img.naturalHeight || img.height;
                    if (!width || !height) {
                        reject(new Error('Empty image'));
                        return;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, width, height);
                    ctx.drawImage(img, 0, 0, width, height);
                    resolve(canvas);
                } catch (err) {
                    reject(err);
                } finally {
                    URL.revokeObjectURL(objectUrl);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('Invalid image'));
            };
            img.src = objectUrl;
        });
    }

    async function decodeImageFile(file) {
        if (!file || !isModeActive) return;
        const upload = {};
        pendingUpload = upload;
        if (file.type && !file.type.startsWith('image/')) {
            pendingUpload = null;
            renderStatus();
            setMessage('reader_err_image', 'error');
            return;
        }

        setMessage(null);
        renderStatus();

        let api;
        try {
            api = await loadZXing();
        } catch {
            if (pendingUpload !== upload) return;
            pendingUpload = null;
            renderStatus();
            setMessage('reader_err_engine', 'error');
            return;
        }

        if (pendingUpload !== upload) return;
        let image;
        let results;
        try {
            image = await rasterizeImageFile(file);
            if (pendingUpload !== upload) return;
            const imageData = image.getContext('2d').getImageData(0, 0, image.width, image.height);
            results = await api.readBarcodes(imageData, UPLOAD_READ_OPTIONS);
        } catch {
            if (pendingUpload !== upload) return;
            pendingUpload = null;
            renderStatus();
            setMessage('reader_err_image', 'error');
            return;
        }

        if (pendingUpload !== upload) return;
        pendingUpload = null;
        const hit = Array.isArray(results) && results.find(r => r && r.isValid !== false && r.text);
        if (!hit) {
            renderStatus();
            setMessage('reader_err_not_code', 'error');
            return;
        }

        showDetection(hit, image, 'upload');
    }

    function legacyCopy(text) {
        const previousFocus = document.activeElement;
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
        document.body.append(field);
        field.select();
        try {
            return document.execCommand('copy');
        } catch {
            return false;
        } finally {
            field.remove();
            if (previousFocus && typeof previousFocus.focus === 'function') {
                previousFocus.focus({ preventScroll: true });
            }
        }
    }

    function announceCopy(announcement) {
        if (announcement === lastLiveMessage) announcement += '\u00A0';
        lastLiveMessage = announcement;
        copyStatus.textContent = '';
        requestAnimationFrame(() => {
            copyStatus.textContent = announcement;
        });
    }

    function showCopyFeedback(ok) {
        clearTimeout(copyTimer);
        copyState = ok ? 'copied' : 'failed';
        copyBtn.toggleAttribute('data-copied', ok);
        copyLabel.textContent = i18n.t(ok ? 'reader_copied' : 'reader_copy_failed');
        announceCopy(copyLabel.textContent);
        copyTimer = setTimeout(() => {
            copyState = null;
            copyBtn.removeAttribute('data-copied');
            copyLabel.textContent = i18n.t('reader_copy');
            copyStatus.textContent = '';
        }, 2000);
    }

    async function copyText(text) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch {
            // Fall back to the browser's legacy clipboard command.
        }
        return legacyCopy(text);
    }

    copyBtn.addEventListener('click', async () => {
        const text = activeEntry?.value;
        if (text) showCopyFeedback(await copyText(text));
    });

    readoutCopyBtn.addEventListener('click', async () => {
        const text = lastValueEl.textContent;
        const ok = await copyText(text);
        if (lastValueEl.textContent !== text) return;
        announceCopy(i18n.t(ok ? 'reader_copied' : 'reader_copy_failed'));
        clearTimeout(readoutCopyTimer);
        readoutCopyBtn.toggleAttribute('data-copied', ok);
        readoutCopyTimer = setTimeout(() => readoutCopyBtn.removeAttribute('data-copied'), 2000);
    });

    lastValueEl.addEventListener('click', () => {
        if (window.getSelection()?.isCollapsed) readoutCopyBtn.click();
    });

    againBtn.addEventListener('click', () => {
        pendingUpload = null;
        cameraSightings.clear();
        startCamera();
    });

    switchCameraBtn.addEventListener('click', () => {
        if (switchCameraBtn.hidden) return;
        pendingUpload = null;
        cameraSightings.clear();
        if (cameraInputs.every(device => device.deviceId)) {
            const current = cameraInputs.findIndex(device => device.deviceId === cameraId);
            cameraId = cameraInputs[(Math.max(0, current) + 1) % cameraInputs.length].deviceId;
        } else {
            cameraId = '';
            cameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
        }
        startCamera();
    });

    torchBtn.addEventListener('click', async () => {
        const track = videoTrack;
        if (!track || torchBtn.disabled) return;
        const next = !torchOn;
        torchBtn.disabled = true;
        try {
            await track.applyConstraints({ advanced: [{ torch: next }] });
            if (track !== videoTrack) return;
            torchOn = next;
            torchBtn.setAttribute('aria-pressed', String(torchOn));
            if (detectedValue !== null) {
                clearCapture();
                setStatus('reader_status_scanning', 'scanning');
                scheduleNextFrame(cameraSession);
            }
        } catch {
            // Ignore torch toggle failures on devices that disallow it.
        } finally {
            if (track === videoTrack) torchBtn.disabled = false;
        }
    });

    fileInput.addEventListener('change', () => {
        unlockAudio();
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (file) decodeImageFile(file);
    });

    dropZone.addEventListener('dragover', event => {
        event.preventDefault();
        dropZone.classList.add('drag-over');
    });

    ['dragleave', 'dragend'].forEach(evt => {
        dropZone.addEventListener(evt, () => dropZone.classList.remove('drag-over'));
    });

    dropZone.addEventListener('drop', event => {
        event.preventDefault();
        dropZone.classList.remove('drag-over');
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) decodeImageFile(file);
    });

    document.addEventListener('visibilitychange', () => {
        if (!isModeActive) return;
        if (document.hidden) {
            stopCamera();
        } else if (detectedValue === null) {
            startCamera();
        }
    });

    document.addEventListener('mode:enter', event => {
        if (event.detail.mode !== 'lector') return;
        isModeActive = true;
        if (!document.hidden) {
            startCamera();
        }
    });

    document.addEventListener('mode:leave', event => {
        if (event.detail.mode !== 'lector') return;
        isModeActive = false;
        pendingUpload = null;
        cameraSightings.clear();
        clearCapture();
        stopCamera();
    });

    document.addEventListener('langchange', () => {
        renderStatus();
        if (messageKey) messageEl.textContent = i18n.t(messageKey);
        if (copyState === 'copied') {
            copyLabel.textContent = i18n.t('reader_copied');
        } else if (copyState === 'failed') {
            copyLabel.textContent = i18n.t('reader_copy_failed');
        } else {
            copyLabel.textContent = i18n.t('reader_copy');
        }
        renderResult();
        renderHistory();
    });

    // Initial render of persisted history and empty result state.
    renderResult();
    renderHistory();
})();
