/* =====================================================================
   main.js — каркас логики лендинга
   Без сборщиков и фреймворков: нативный ES-модульный код в одном файле.
   Блоки:
     - config           (endpoint формы и настройки)
     - prefersReducedMotion / animations (заготовка под анимации)
     - RSVP-форма       (добавление/удаление строк, валидация, сабмит)
   Детали подгоним под макет и выбранный form-сервис.
===================================================================== */
(() => {
  "use strict";

  // гейт для CSS: блоки прячем под анимацию только когда JS жив
  document.documentElement.classList.add("js");

  /* ------------------------------------------------------------------
     CONFIG — заполнить перед деплоем
  ------------------------------------------------------------------ */
  const config = {
    // дата/время события для таймера (ISO 8601 с таймзоной МСК)
    eventDate: "2026-09-12T15:00:00+03:00",   // начало церемонии (МСК)

    // URL веб-приложения Google Apps Script (см. SETUP-RSVP.md).
    // Пустая строка = отправка не настроена (данные просто логируются в консоль).
    endpoint: "https://script.google.com/macros/s/AKfycbwQUBzeAAt8b_Bcq0QmyTWU1o_mVO_9bvcis-rWbzSD-z-okhOym-KG36Dkyo4zTS3R/exec",
    maxGuests: 0,            // 0 = без лимита; иначе мягкий лимит
  };

  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ------------------------------------------------------------------
     ДОСТУПНОСТЬ: уважаем prefers-reduced-motion
     Анимации запускаем только если пользователь не просил их выключить.
  ------------------------------------------------------------------ */
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initAnimations() {
    const targets = $$("[data-animate]");
    if (!targets.length) return;

    // каскад: порядковый номер внутри своего экрана → transition-delay
    $$(".screen, .footer").forEach((screen) => {
      $$("[data-animate]", screen).forEach((el, i) => {
        el.style.setProperty("--order", i);
      });
    });

    // нет анимаций или нет IO — просто показываем всё сразу
    if (reduceMotion || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          io.unobserve(e.target);
        }
      }
    }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });

    targets.forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------------------------
     ПРИЛИПАНИЕ СКРОЛЛА 1→2 (только первый стык, как сторис)
     CSS-снапа нет. Здесь: пока пользователь на экране 1, любой скролл/свайп
     вниз плавно «защёлкивает» на экран 2 (и наоборот вверх — на верх).
     Экраны 2-4 не трогаем — там полностью нативный свободный скролл.
  ------------------------------------------------------------------ */
  function initScreenSnap() {
    if (reduceMotion) return;
    // только тач-устройства: на десктопе колесо даёт рывок — там оставляем нативный скролл
    const isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    if (!isTouch) return;
    const screen2 = $(".screen--2");
    if (!screen2 || !$(".screen--1")) return;

    let animating = false;
    let releaseTimer = 0;

    // координата верха экрана 2 в документе = граница 1↔2
    const boundaryY = () =>
      Math.round(screen2.getBoundingClientRect().top + window.scrollY);

    const animateTo = (top) => {
      animating = true;
      window.scrollTo({ top, behavior: "smooth" });
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => { animating = false; }, 650);
    };

    // --- колесо / тачпад (десктоп) ---
    window.addEventListener("wheel", (e) => {
      if (animating) { e.preventDefault(); return; }
      const B = boundaryY();
      const y = window.scrollY;
      if (y < B - 1) {                                   // мы ещё на экране 1
        if (e.deltaY > 0) { e.preventDefault(); animateTo(B); }            // вниз → экран 2
        else if (e.deltaY < 0 && y > 0) { e.preventDefault(); animateTo(0); } // вверх → верх
      }
    }, { passive: false });

    // --- свайп (мобила) ---
    let startY = 0, controlled = false, target = null;

    window.addEventListener("touchstart", (e) => {
      startY = e.touches[0].clientY;
      controlled = window.scrollY < boundaryY() - 1;     // активны только в зоне экрана 1
      target = null;
    }, { passive: true });

    window.addEventListener("touchmove", (e) => {
      if (animating) { e.preventDefault(); return; }
      if (!controlled) return;                           // экраны 2-4 — нативно
      e.preventDefault();                                // замораживаем экран 1 на время жеста
      const dy = startY - e.touches[0].clientY;          // >0 = свайп вверх (листаем вниз)
      if (target === null && Math.abs(dy) > 5) {
        target = dy > 0 ? boundaryY() : 0;               // фиксируем направление на старте жеста
      }
    }, { passive: false });

    const endTouch = () => {
      if (controlled && target !== null) animateTo(target);  // даже маленький свайп = переход
      controlled = false;
      target = null;
    };
    window.addEventListener("touchend", endTouch, { passive: true });
    window.addEventListener("touchcancel", endTouch, { passive: true });
  }

  /* ------------------------------------------------------------------
     ТАЙМЕР ОБРАТНОГО ОТСЧЁТА (под датой, над календарём)
     Рендерит дни/часы/минуты/секунды в #countdown.
  ------------------------------------------------------------------ */
  function initCountdown() {
    const el = $("#countdown");
    if (!el) return;
    const target = new Date(config.eventDate).getTime();
    if (Number.isNaN(target)) return;

    const units = [
      { key: "days",    label: "дней" },
      { key: "hours",   label: "часов" },
      { key: "minutes", label: "минут" },
      { key: "seconds", label: "секунд" },
    ];

    // разметка один раз, дальше обновляем только числа
    el.innerHTML = units
      .map((u) => `
        <div class="countdown__unit">
          <span class="countdown__num" data-unit="${u.key}">00</span>
          <span class="countdown__label">${u.label}</span>
        </div>`)
      .join("");

    const nums = {};
    units.forEach((u) => (nums[u.key] = el.querySelector(`[data-unit="${u.key}"]`)));
    const pad = (n) => String(n).padStart(2, "0");

    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        el.dataset.done = "true";
        Object.values(nums).forEach((n) => (n.textContent = "00"));
        clearInterval(timer);
        return;
      }
      const s = Math.floor(diff / 1000);
      nums.days.textContent    = String(Math.floor(s / 86400));
      nums.hours.textContent   = pad(Math.floor((s % 86400) / 3600));
      nums.minutes.textContent = pad(Math.floor((s % 3600) / 60));
      nums.seconds.textContent = pad(s % 60);
    };

    tick();
    const timer = setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------------
     КАЛЕНДАРЬ (месяц события, выделен день свадьбы)
     Дату парсим из строки (без Date-конструктора), чтобы не словить
     сдвиг по таймзоне.
  ------------------------------------------------------------------ */
  function initCalendar() {
    const grid = $("#calendar");
    if (!grid) return;
    const m = config.eventDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return;
    const year = +m[1], month = +m[2] - 1, eventDay = +m[3];

    const months = ["январь","февраль","март","апрель","май","июнь","июль",
                    "август","сентябрь","октябрь","ноябрь","декабрь"];
    const titleEl = $("#cal-title");
    if (titleEl) titleEl.textContent = months[month];

    const heads = ["пн","вт","ср","чт","пт","сб","вс"];
    const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;   // пн = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let html = heads
      .map((h, i) => `<span class="cal-cell cal-head${i >= 5 ? " is-weekend" : ""}">${h}</span>`)
      .join("");
    for (let i = 0; i < startOffset; i++) html += `<span class="cal-cell"></span>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const weekend = (startOffset + day - 1) % 7 >= 5;
      const isEvent = day === eventDay;
      html += `<span class="cal-cell cal-day${weekend ? " is-weekend" : ""}${isEvent ? " is-event" : ""}">${day}</span>`;
    }
    grid.innerHTML = html;
  }

  /* ------------------------------------------------------------------
     RSVP-ФОРМА
  ------------------------------------------------------------------ */
  function initRsvp() {
    const form     = $("#rsvp-form");
    const list     = $("#guests");
    const template = $("#guest-row");
    const addBtn   = $("#add-guest");
    const status   = $("#rsvp-status");
    if (!form || !list || !template) return;

    // focus=true только по клику «+ добавить»; на старте НЕ фокусим,
    // иначе браузер прокручивает страницу к форме при загрузке.
    const addRow = (focus = false) => {
      if (config.maxGuests && list.children.length >= config.maxGuests) return;
      const row = template.content.firstElementChild.cloneNode(true);
      list.appendChild(row);
      if (focus) row.querySelector(".guest__input")?.focus();
      syncRemoveButtons();
    };

    const removeRow = (row) => {
      row.remove();
      syncRemoveButtons();
    };

    // первую строку удалять нельзя (минимум один гость)
    const syncRemoveButtons = () => {
      const rows = $$(".guest", list);
      rows.forEach((row, i) => {
        const btn = row.querySelector(".guest__remove");
        if (btn) btn.hidden = rows.length === 1;
      });
    };

    // собрать данные в массив персон
    const collect = () =>
      $$(".guest", list)
        .map((row) => ({
          first_name: row.querySelector('[name="first_name"]').value.trim(),
          last_name:  row.querySelector('[name="last_name"]').value.trim(),
        }))
        .filter((p) => p.first_name || p.last_name);

    const setStatus = (msg, state) => {
      status.textContent = msg;
      if (state) status.dataset.state = state;
      else status.removeAttribute("data-state");
    };

    // делегирование: клик по «удалить»
    list.addEventListener("click", (e) => {
      const btn = e.target.closest(".guest__remove");
      if (btn) removeRow(btn.closest(".guest"));
    });

    addBtn?.addEventListener("click", () => addRow(true));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setStatus("", null);

      // honeypot: бот заполнил скрытое поле — тихо «успех», ничего не шлём
      if (form.elements["_hp"]?.value) {
        setStatus("Готово, вы записаны.", "success");
        return;
      }

      const guests = collect();
      if (guests.length === 0 || guests.some((g) => !g.first_name || !g.last_name)) {
        setStatus("Укажите имя и фамилию в каждой строке.", "error");
        return;
      }

      // отправка ещё не настроена — просто логируем (см. SETUP-RSVP.md)
      if (!config.endpoint) {
        console.log("RSVP collected:", guests);
        setStatus("Отправка не настроена: добавьте endpoint в js/main.js.", "error");
        return;
      }

      const submitBtn = $("#submit-rsvp");
      const payload = { guests, page: location.href };

      submitBtn.disabled = true;
      setStatus("Отправляем…", null);
      try {
        // mode:"no-cors" + тело без кастомных заголовков = «простой» запрос
        // без CORS-префлайта; Apps Script стабильно его принимает.
        await fetch(config.endpoint, {
          method: "POST",
          mode: "no-cors",
          body: JSON.stringify(payload),
        });
        setStatus("Готово, вы записаны! Спасибо 💛", "success");
        list.innerHTML = "";   // очищаем и оставляем одну пустую строку
        addRow();
      } catch (err) {
        setStatus("Не удалось отправить. Проверьте интернет и попробуйте ещё раз.", "error");
      } finally {
        submitBtn.disabled = false;
      }
    });

    // старт: одна пустая строка
    if (list.children.length === 0) addRow();
  }

  /* ------------------------------------------------------------------
     BOOTSTRAP
  ------------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", () => {
    initAnimations();
    initScreenSnap();
    initCountdown();
    initCalendar();
    initRsvp();
  });
})();
