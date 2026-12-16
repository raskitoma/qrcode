(() => {
    const i18n = window.I18N;
    i18n.register({
        en: {
            bc_subtitle: 'Generate 1D and 2D barcodes for products, inventory and labels.',
            bc_type: 'Barcode type',
            bc_content: 'Barcode content',
            bc_code128: 'Code 128 — letters, numbers and symbols',
            bc_ean13: 'EAN-13 — products (12–13 digits)',
            bc_itf14: 'ITF-14 — cartons and logistics',
            bc_show_text: 'Human-readable text',
            bc_show: 'Show',
            bc_hide: 'Hide',
            bc_height: 'Bar height',
            bc_image: 'Generated barcode',
            bc_png: 'Download PNG',
            bc_print: 'Print',
            bc_valid: 'Valid',
            bc_invalid: 'Invalid',
            bc_bad_digit: 'Expected check digit',
            bc_colors: 'Choose different bar and background colors.',
            bc_failed: 'Could not generate the barcode.',
            bc_popup: 'Allow pop-ups to print the barcode.',
            bc_rule_code128: 'Use 1–80 printable ASCII characters.',
            bc_rule_code39: 'Use 1–43 characters from 0–9, A–Z, space or -.$/+%.',
            bc_rule_ean13: 'Use 12 or 13 digits.',
            bc_rule_ean8: 'Use 7 or 8 digits.',
            bc_rule_upca: 'Use 11 or 12 digits.',
            bc_rule_itf14: 'Use 13 or 14 digits.',
            bc_rule_codabar: 'Use 1–40 digits or -$:/.+ with optional A–D start and stop letters.',
            bc_rule_datamatrix: 'Use encodable text up to 500 characters.',
            bc_rule_pdf417: 'Use encodable text up to 800 characters.'
        },
        es: {
            bc_subtitle: 'Genera códigos de barras 1D y 2D para productos, inventario y etiquetas.',
            bc_type: 'Tipo de barcode',
            bc_content: 'Contenido del barcode',
            bc_code128: 'Code 128 — letras, números y símbolos',
            bc_ean13: 'EAN-13 — productos (12–13 dígitos)',
            bc_itf14: 'ITF-14 — cajas y logística',
            bc_show_text: 'Texto legible',
            bc_show: 'Mostrar',
            bc_hide: 'Ocultar',
            bc_height: 'Altura de las barras',
            bc_image: 'Código de barras generado',
            bc_png: 'Descargar PNG',
            bc_print: 'Imprimir',
            bc_valid: 'Válido',
            bc_invalid: 'Inválido',
            bc_bad_digit: 'Dígito de control esperado',
            bc_colors: 'Elige colores distintos para las barras y el fondo.',
            bc_failed: 'No se pudo generar el código de barras.',
            bc_popup: 'Permite las ventanas emergentes para imprimir el código.',
            bc_rule_code128: 'Usa de 1 a 80 caracteres ASCII imprimibles.',
            bc_rule_code39: 'Usa de 1 a 43 caracteres entre 0–9, A–Z, espacio o -.$/+%.',
            bc_rule_ean13: 'Usa 12 o 13 dígitos.',
            bc_rule_ean8: 'Usa 7 u 8 dígitos.',
            bc_rule_upca: 'Usa 11 o 12 dígitos.',
            bc_rule_itf14: 'Usa 13 o 14 dígitos.',
            bc_rule_codabar: 'Usa de 1 a 40 dígitos o -$:/.+, con letras A–D opcionales al inicio y al final.',
            bc_rule_datamatrix: 'Usa texto que quepa en el código, hasta 500 caracteres.',
            bc_rule_pdf417: 'Usa texto que quepa en el código, hasta 800 caracteres.'
        }
    });

    const form = document.getElementById('barcode-form');
    const type = form.elements.type;
    const content = form.elements.text;
    const hint = document.getElementById('bc-hint');
    const paper = document.getElementById('bc-paper');
    const image = document.getElementById('bc-image');
    const placeholder = document.getElementById('bc-placeholder');
    const format = document.getElementById('bc-format');
    const pngLink = document.getElementById('bc-png');
    const svgLink = document.getElementById('bc-svg');
    const print = document.getElementById('bc-print');
    const heightLabel = document.getElementById('bc-height-value');
    const matrixTypes = ['datamatrix', 'pdf417'];
    const numericTypes = ['ean13', 'ean8', 'upca', 'itf14'];
    let timer;
    let request;
    let objectUrl;
    let previewBlob;
    let status;

    function renderHint() {
        hint.hidden = !status;
        hint.replaceChildren();
        content.setAttribute('aria-invalid', String(status?.kind === 'invalid'));
        if (!status) return;

        const { kind, validation } = status;
        hint.classList.toggle('hint-ok', kind === 'valid');
        hint.classList.toggle('hint-error', kind !== 'valid');
        if (kind === 'valid') {
            hint.append(`✓ ${i18n.t('bc_valid')}`);
            if (validation.check_digit !== null) {
                hint.append(` · ${format.textContent}: ${validation.normalized.slice(0, -1)}`);
                const digit = document.createElement('span');
                digit.className = 'chk';
                digit.textContent = validation.check_digit;
                hint.append(digit);
            }
        } else if (kind === 'invalid') {
            const expected = validation.error.match(/wrong check digit \(expected ([0-9])\)$/);
            const rule = expected
                ? `${i18n.t('bc_bad_digit')} ${expected[1]}.`
                : i18n.t(`bc_rule_${type.value}`);
            hint.textContent = `${i18n.t('bc_invalid')} · ${rule}`;
        } else {
            hint.textContent = i18n.t(`bc_${kind}`);
        }
    }

    function clearPreview() {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = null;
        previewBlob = null;
        image.removeAttribute('src');
        paper.hidden = format.hidden = true;
        placeholder.hidden = false;
        for (const link of [pngLink, svgLink]) {
            link.removeAttribute('href');
            link.setAttribute('aria-disabled', 'true');
        }
        print.disabled = true;
    }

    async function updatePreview(params, signal) {
        try {
            const query = new URLSearchParams({ type: params.get('type'), text: params.get('text') });
            const response = await fetch(`/barcode/validate?${query}`, { signal });
            if (!response.ok) throw new Error('Validation failed');
            const validation = await response.json();
            if (signal.aborted) return;
            const sameColor = params.get('fg_color') === params.get('bg_color');
            if (!validation.valid || sameColor) {
                status = { kind: validation.valid ? 'colors' : 'invalid', validation };
                renderHint();
                return;
            }

            const preview = await fetch(`/barcode?${params}`, { signal });
            if (!preview.ok) throw new Error('Preview failed');
            const blob = await preview.blob();
            if (signal.aborted) return;

            previewBlob = blob;
            objectUrl = URL.createObjectURL(previewBlob);
            image.src = objectUrl;
            paper.style.setProperty('--barcode-paper', params.get('bg_color'));
            paper.hidden = format.hidden = false;
            placeholder.hidden = true;

            params.set('format', 'svg');
            params.set('download', '1');
            svgLink.href = `/barcode?${params}`;
            params.set('format', 'png');
            pngLink.href = `/barcode?${params}`;
            for (const link of [pngLink, svgLink]) link.removeAttribute('aria-disabled');
            print.disabled = false;

            status = { kind: 'valid', validation };
            renderHint();
        } catch {
            if (signal.aborted) return;
            status = { kind: 'failed' };
            renderHint();
        }
    }

    function schedulePreview() {
        clearTimeout(timer);
        request?.abort();
        clearPreview();
        status = null;
        renderHint();

        const isMatrix = matrixTypes.includes(type.value);
        for (const control of form.querySelectorAll('[data-linear-barcode]')) control.hidden = isMatrix;
        paper.parentElement.toggleAttribute('data-matrix', isMatrix);
        content.inputMode = numericTypes.includes(type.value) ? 'numeric' : 'text';
        heightLabel.value = `${form.elements.height.value}%`;
        format.textContent = type.selectedOptions[0].textContent.split(/ — | \(2D\)/)[0];

        if (!content.value.trim()) return;
        const params = new URLSearchParams(new FormData(form));
        const controller = new AbortController();
        request = controller;
        timer = setTimeout(() => updatePreview(params, controller.signal), 250);
    }

    print.addEventListener('click', () => {
        const popup = window.open('', '_blank', 'popup');
        if (!popup) {
            status = { kind: 'popup' };
            renderHint();
            return;
        }

        popup.opener = null;
        const doc = popup.document;
        doc.documentElement.lang = i18n.lang;
        doc.title = format.textContent;
        const printImage = doc.createElement('img');
        printImage.alt = i18n.t('bc_image');
        printImage.style.maxWidth = '100%';
        printImage.addEventListener('load', () => {
            popup.focus();
            popup.print();
        }, { once: true });
        printImage.addEventListener('error', () => {
            popup.close();
            status = { kind: 'failed' };
            renderHint();
        }, { once: true });
        printImage.src = popup.URL.createObjectURL(previewBlob);
        doc.body.append(printImage);
    });

    form.addEventListener('input', schedulePreview);
    form.addEventListener('submit', event => event.preventDefault());
    document.addEventListener('langchange', renderHint);
    document.addEventListener('mode:enter', event => {
        if (event.detail.mode === 'barcode' && !objectUrl) schedulePreview();
    });
})();
