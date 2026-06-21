/* =====================================================================
   rsvp.gs — приём заявок RSVP в Google Apps Script
   Делает две вещи на каждую отправку формы:
     1) дописывает строку(и) в Google-таблицу;
     2) шлёт уведомление в Telegram.
   Токен бота и chat_id живут ЗДЕСЬ (на серверах Google), в коде сайта их нет.

   Установка — см. SETUP-RSVP.md. Коротко:
     1. Таблица → Расширения → Apps Script → вставить этот код.
     2. Заполнить TG_TOKEN и TG_CHAT_ID ниже.
     3. Развернуть → Веб-приложение → доступ «Все» → скопировать URL.
     4. URL вставить в js/main.js → config.endpoint.
===================================================================== */

// --- ЗАПОЛНИТЬ ---
var TG_TOKEN   = "PASTE_BOT_TOKEN";   // токен бота от @BotFather
var TG_CHAT_ID = "PASTE_CHAT_ID";     // твой numeric id (или id группы)
// -----------------

// приём данных формы (POST из браузера)
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var guests = (data && Array.isArray(data.guests)) ? data.guests : [];
    if (!guests.length) return json_({ ok: false, error: "no guests" });

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var now = new Date();
    guests.forEach(function (g) {
      sheet.appendRow([
        now,
        String(g.first_name || "").trim(),
        String(g.last_name || "").trim(),
        String(data.page || "")
      ]);
    });

    notifyTelegram_(guests, now);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// открытие URL в браузере — простая проверка, что деплой жив
function doGet() {
  return json_({ ok: true, hint: "RSVP endpoint is alive" });
}

function notifyTelegram_(guests, now) {
  if (!TG_TOKEN || TG_TOKEN.indexOf("PASTE") === 0) return;
  if (!TG_CHAT_ID || String(TG_CHAT_ID).indexOf("PASTE") === 0) return;

  var lines = guests.map(function (g, i) {
    return (i + 1) + ". " + (g.first_name || "") + " " + (g.last_name || "");
  }).join("\n");

  var when = Utilities.formatDate(now, "Europe/Moscow", "dd.MM.yyyy HH:mm");
  var text = "🎉 Новая запись на свадьбу!\n\n" + lines + "\n\n🕒 " + when;

  UrlFetchApp.fetch("https://api.telegram.org/bot" + TG_TOKEN + "/sendMessage", {
    method: "post",
    payload: { chat_id: TG_CHAT_ID, text: text },
    muteHttpExceptions: true
  });
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
