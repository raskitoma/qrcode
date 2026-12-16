(() => {
    const tabs = [...document.querySelectorAll('.mode-tab')];
    let activeMode;

    function syncMode() {
        const hash = window.location.hash;
        const mode = hash === '#barcode' || hash === '#lector' ? hash.slice(1) : 'qr';
        if (mode === activeMode) return;

        if (activeMode) {
            document.dispatchEvent(new CustomEvent('mode:leave', { detail: { mode: activeMode } }));
        }

        tabs.forEach(tab => {
            const selected = tab.dataset.mode === mode;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            const panel = document.getElementById(tab.getAttribute('aria-controls'));
            panel.hidden = !selected;
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-labelledby', tab.id);
        });

        activeMode = mode;
        document.dispatchEvent(new CustomEvent('mode:enter', { detail: { mode } }));
    }

    function select(tab) {
        window.location.hash = tab.dataset.mode === 'qr' ? '' : tab.dataset.mode;
    }

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', event => {
            const destinations = {
                ArrowLeft: (index + tabs.length - 1) % tabs.length,
                ArrowRight: (index + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1
            };
            const next = tabs[destinations[event.key]];
            if (!next) return;
            event.preventDefault();
            next.focus();
            select(next);
        });
    });

    // The reader may attach its event listeners during DOMContentLoaded.
    document.addEventListener('DOMContentLoaded', () => {
        window.addEventListener('hashchange', syncMode);
        setTimeout(syncMode, 0);
    });
})();
