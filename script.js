// ===================================================
// NAVBAR, MENIU MOBIL, ANIMAȚII
// ===================================================

const navbar = document.getElementById('navbar');
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('navLinks');

// Navbar: fundal blur după scroll
function updateNavbar() {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
}
window.addEventListener('scroll', updateNavbar, { passive: true });
updateNavbar();

// Meniu mobil
function setMenuOpen(open) {
    hamburger.classList.toggle('active', open);
    navLinks.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', String(open));
    hamburger.setAttribute('aria-label', open ? 'Închide meniul' : 'Deschide meniul');
}

hamburger.addEventListener('click', () => {
    setMenuOpen(!navLinks.classList.contains('active'));
});

navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => setMenuOpen(false));
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navLinks.classList.contains('active')) {
        setMenuOpen(false);
        hamburger.focus();
    }
});

// Apariție la scroll (IntersectionObserver). Fără JS conținutul rămâne vizibil.
const revealElements = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.15, rootMargin: '0px 0px -50px 0px' });
    revealElements.forEach(el => revealObserver.observe(el));
} else {
    revealElements.forEach(el => el.classList.add('active'));
}

// ===================================================
// PROGRAM (ora României, indiferent de fusul clientului)
// ===================================================

const MENU_OPEN_HOUR = 6;    // meniul apare de la 06:00
const MENU_CLOSE_HOUR = 15;  // și dispare la 15:00
const MENU_DAYS = [1, 2, 3, 4, 5]; // luni - vineri

function getBucharestNow() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Bucharest',
        weekday: 'short',
        hour: '2-digit',
        hour12: false
    }).formatToParts(new Date());

    const get = (type) => parts.find(p => p.type === type).value;
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
        day: dayMap[get('weekday')],
        hour: parseInt(get('hour'), 10) % 24
    };
}

// ===================================================
// MENIUL ZILEI DIN GOOGLE SHEETS
// ===================================================

const SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQeXZAfQxuVCEPu8k4aA4MzbZvgXLm3sriV1_P28teY-vcDjoyvLOAf2LsxQNOkahoxcxJedL9K2WZ7/pub?output=csv";
const CACHE_KEY = 'radu-catering-menu-v1';

// Parser CSV corect: ghilimele, virgule în text, \r\n
function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (c === '"') { inQuotes = false; }
            else { field += c; }
        } else if (c === '"') {
            inQuotes = true;
        } else if (c === ',') {
            row.push(field); field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(field); field = '';
            rows.push(row); row = [];
        } else {
            field += c;
        }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }

    return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

// "22.11.2026" -> "Duminică, 22 Noiembrie 2026"
function formatMenuDate(raw) {
    const m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec((raw || '').trim());
    if (!m) return raw || '';
    const date = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12));
    if (isNaN(date)) return raw;
    const text = new Intl.DateTimeFormat('ro-RO', {
        timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(date);
    return text.charAt(0).toUpperCase() + text.slice(1);
}

function setRow(id, parts) {
    const el = document.getElementById(id);
    if (!el) return;
    const text = parts.filter(Boolean).join(' + ');
    el.textContent = text;
    // ascundem rândul întreg dacă nu are conținut
    const row = el.closest('.menu-row');
    if (row) row.hidden = !text;
}

function renderMenu(data) {
    const dateEl = document.getElementById('dyn-date');
    if (dateEl && data.data) dateEl.textContent = formatMenuDate(data.data);
    setRow('dyn-soup', [data.ciorba_1, data.ciorba_2]);
    setRow('dyn-main', [data.fel_1, data.fel_2, data.fel_3]);
}

function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}
function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* ignorat */ }
}

async function fetchDailyMenu() {
    // 1. Afișăm imediat ultimul meniu salvat (evită "flash"-ul de text gol)
    const cached = readCache();
    if (cached) renderMenu(cached);

    // 2. Reîmprospătăm din Google Sheets (citim după NUME de rând, nu după poziție)
    try {
        const response = await fetch(SHEET_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error('Răspuns invalid de la Google Sheets: ' + response.status);

        const rows = parseCSV(await response.text());
        const data = {};
        rows.forEach(r => {
            if (r.length >= 2) data[r[0].trim().toLowerCase()] = r.slice(1).join(',').trim();
        });

        if (!data.ciorba_1 && !data.fel_1) throw new Error('Meniul din Sheets este gol');

        renderMenu(data);
        writeCache(data);
    } catch (error) {
        console.error('Meniul nu a putut fi încărcat din Sheets.', error);
        if (!cached) {
            const soup = document.getElementById('dyn-soup');
            if (soup) soup.textContent = 'Meniul zilei nu a putut fi încărcat. Sună-ne la 0756 563 266.';
        }
    }
}

// ===================================================
// MENIU DESCHIS / ÎNCHIS
// ===================================================

function isMenuEnabledFromConfig() {
    return typeof MENIU_ACTIV === 'undefined' ? true : Boolean(MENIU_ACTIV);
}

function checkMenuAvailability(menuEnabled = isMenuEnabledFromConfig()) {
    const { day, hour } = getBucharestNow();

    const activeMenu = document.getElementById('active-menu-container');
    const closedMenu = document.getElementById('closed-menu-container');
    const closedTitle = closedMenu.querySelector('h3');
    const closedDesc = closedMenu.querySelector('p');

    const isWeekend = !MENU_DAYS.includes(day);
    const showWeekendMessage = !menuEnabled || isWeekend;
    const isOpen = !showWeekendMessage && hour >= MENU_OPEN_HOUR && hour < MENU_CLOSE_HOUR;

    if (isOpen) {
        activeMenu.style.display = 'block';
        closedMenu.style.display = 'none';
        fetchDailyMenu();
    } else {
        activeMenu.style.display = 'none';
        closedMenu.style.display = 'flex';

        if (showWeekendMessage) {
            closedTitle.textContent = 'Un weekend delicios!';
            closedDesc.innerHTML = 'Meniul zilei este disponibil doar de <strong>luni până vineri</strong>. Vă așteptăm cu un meniu proaspăt de la începutul săptămânii!';
        } else if (hour < MENU_OPEN_HOUR) {
            closedTitle.textContent = 'Bună dimineața!';
            closedDesc.innerHTML = 'Meniul de astăzi apare aici începând cu ora <strong>06:00</strong>.';
        } else {
            closedTitle.textContent = 'Bucătăria se odihnește';
            closedDesc.innerHTML = 'Am epuizat preparatele de astăzi! Vă așteptăm cu un meniu proaspăt și delicios mâine dimineață!';
        }
    }
}

const initialMenuEnabled = isMenuEnabledFromConfig();
checkMenuAvailability(initialMenuEnabled);

if (window.location.protocol.startsWith('http')) {
    fetch('meniu-activ.js', { cache: 'no-store' })
        .then(res => (res.ok ? res.text() : ''))
        .then(text => {
            const match = /^\s*(?:(?:const|let|var)\s+)?MENIU_ACTIV\s*=\s*(true|false)\b/m.exec(text);
            if (!match) return;
            const freshEnabled = match[1] === 'true';
            if (freshEnabled !== initialMenuEnabled) {
                checkMenuAvailability(freshEnabled);
            }
        })
        .catch(() => { /* păstrăm valoarea din scriptul încărcat */ });
}

// ===================================================
// GALERIE FOTO (după nume de fișier)
// ===================================================
// Pune pozele în images/galerie/ cu numele galerie-1, galerie-2, galerie-3 ... (până la GALLERY_SLOTS).
// Formate acceptate: .webp, .jpg, .jpeg, .png. Nu mai trebuie modificat nimic în cod:
// site-ul afișează automat pozele care există și ignoră numerele lipsă.
// Cât timp nu există nicio poză, apar spații rezervate. Descrierea (alt) vine din GALLERY_ALT, opțional.

const GALLERY_SLOTS = 12;
const GALLERY_EXT = ['webp', 'jpg', 'jpeg', 'png'];
const GALLERY_ALT = {
    // 1: 'Platou festiv pentru nuntă',
};

function loadFirstExisting(base) {
    return new Promise((resolve) => {
        let i = 0;
        const tryNext = () => {
            if (i >= GALLERY_EXT.length) return resolve(null);
            const src = base + '.' + GALLERY_EXT[i++];
            const img = new Image();
            img.onload = () => resolve(src);
            img.onerror = tryNext;
            img.src = src;
        };
        tryNext();
    });
}

(async function initGallery() {
    const grid = document.getElementById('gallery-grid');
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    if (!grid) return;

    const slots = Array.from({ length: GALLERY_SLOTS }, (_, i) => i + 1);
    const found = (await Promise.all(
        slots.map(async (n) => ({ n, src: await loadFirstExisting('images/galerie/galerie-' + n) }))
    )).filter(item => item.src);

    if (found.length === 0) {
        const camera = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h3l2-3h8l2 3h3v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg>';
        for (let i = 0; i < 6; i++) {
            const div = document.createElement('div');
            div.className = 'gallery-item gallery-placeholder';
            div.innerHTML = camera + '<span>Fotografii în curând</span>';
            grid.appendChild(div);
        }
        return;
    }

    found.forEach(({ n, src }) => {
        const alt = GALLERY_ALT[n] || 'Fotografie din galeria Radu Catering';
        const figure = document.createElement('figure');
        figure.className = 'gallery-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Mărește fotografia ' + n);
        const img = document.createElement('img');
        img.src = src;
        img.alt = alt;
        img.loading = 'lazy';
        btn.appendChild(img);
        btn.addEventListener('click', () => {
            lightboxImg.src = src;
            lightboxImg.alt = alt;
            lightbox.showModal();
        });
        figure.appendChild(btn);
        grid.appendChild(figure);
    });

    document.getElementById('lightbox-close').addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });
})();
