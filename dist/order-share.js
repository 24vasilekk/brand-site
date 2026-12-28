let nextOrder = 0;
const orderButtons = new Map();
function refreshOrders() {
  const seconds = Math.max(0, Math.ceil((nextOrder - Date.now()) / 1000));
  for (const [button, busy] of orderButtons) {
    button.disabled = busy() || seconds > 0;
    button.textContent = seconds > 15 ? 'Отправка временно ограничена' :
      seconds ? 'Повторить через ' + seconds + ' с' : 'Отправить заказ в Telegram';
  }
  if (seconds) setTimeout(refreshOrders, 1000);
}
function setupOrder(button, link, status) {
  let selection = [];
  let busy = false;
  orderButtons.set(button, () => busy);
  const contact = document.createElement("input");
  contact.placeholder = "@username для ответа";
  contact.setAttribute("aria-label", "Ваш Telegram для ответа");
  contact.autocomplete = "off";
  contact.maxLength = 33;
  button.before(contact);
  const manual = document.createElement('button');
  manual.className = "manual-photo";
  manual.hidden = true;
  manual.textContent = 'Поделиться фото';
  button.after(manual);
  let files = [];
  manual.onclick = async () => {
    try {
      await navigator.share({files});
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Не удалось передать фото. Откройте чат ниже.';
    }
  };
  link.href = "https://t.me/usmgmt";
  link.textContent = "Открыть чат без фото";
  async function whitePhoto(item, caption) {
    const img = new Image();
    img.src = item.image;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1200, canvas.height);
    const scale = 1100 / Math.max(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (1200-w)/2, (1200-h)/2, w, h);
    ctx.fillStyle = "#830000";
    ctx.textAlign = "center";
    ctx.font = "bold 36px Arial";
    ctx.fillText(item.name, 600, 1190, 1130);
    ctx.font = "32px Arial";
    ctx.fillText(caption, 600, 1260, 1130);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
    if (!blob) throw new Error('JPEG');
    return new File([blob], item.name.replace('/', '-') + '.jpg', {type:'image/jpeg'});
  }

  button.onclick = async () => {
    if (busy || !selection.length || Date.now() < nextOrder) return;
    const username = contact.value.trim().replace(/^@/, "");
    if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(username)) {
      status.textContent = "Укажите свой ник в Telegram для ответа.";
      contact.focus();
      return;
    }
    const snapshot = selection;
    busy = true;
    button.disabled = true;
    status.textContent = "Отправляем фото…";
    try {
      const data = new FormData();
      data.append("username", username);
      for (const item of snapshot) {
        data.append("photo", await whitePhoto(item, item.name));
        data.append("label", item.name);
      }
      const response = await fetch("/api/order", {
        method:"POST", body:data, headers:{"X-US-Order":"1"}, signal:AbortSignal.timeout(45000)
      });
      if (response.status === 429) {
        const delay = Number(response.headers.get('Retry-After')) || 15;
        nextOrder = Date.now() + delay * 1000;
        status.textContent = delay > 15 ? 'Слишком много попыток. Отправка с этой сети ограничена до ' +
          new Date(nextOrder).toLocaleString('ru-RU') : 'Подождите немного перед повторной отправкой.';
        return;
      }
      if (!response.ok || !(await response.json()).ok) throw new Error("Order failed");
      nextOrder = Date.now() + 15000;
      if (snapshot === selection) {
        status.textContent = "Мы с вами свяжемся в ближайшее время!";
        button.hidden = contact.hidden = true;
        link.textContent = "Написать нам";
        link.classList.add('order-success');
      }
    } catch {
      status.textContent = "Отправку фото подтвердить не удалось. Напишите @usmgmt.";
    } finally {
      busy = false;
      refreshOrders();
    }
  };
  return items => {
    selection = items;
    link.classList.remove('order-success');
    link.textContent = 'Открыть чат без фото';
    button.hidden = contact.hidden = manual.hidden = true;
    files = [];
    button.textContent = "Отправить заказ в Telegram";
    status.textContent = "";
    if (!items.length) return;
    status.textContent = 'Готовим заказ…';
    checkOrderService().then(async ready => {
      if (selection !== items) return;
      if (ready && items.length <= 10) {
        button.hidden = contact.hidden = false;
        status.textContent = '';
        return;
      }
      link.textContent = 'Написать в Telegram';
      status.textContent = 'Чат откроется без вложений.';
      if (!navigator.share || !navigator.canShare) return;
      try {
        const photos = [];
        for (const item of items) {
          photos.push(await whitePhoto(item, items.length === 1 ?
            'Здравствуйте! Хочу заказать футболку с этим принтом.' :
            'Здравствуйте! Хочу заказать изделие с данным дизайном'));
          if (selection !== items) return;
        }
        if (!navigator.canShare({files:photos})) return;
        files = photos;
        manual.hidden = false;
        status.textContent = 'Для отправки фото выберите Telegram → @usmgmt.';
      } catch {
        if (selection === items) status.textContent = 'Откройте чат без фото.';
      }
    });
  };
}

let orderService;
function checkOrderService() {
  if (!AbortSignal.timeout) return Promise.resolve(false);
  return orderService ??= fetch('/api/order', {cache:'no-store',signal:AbortSignal.timeout(4000)})
    .then(async response => response.ok && (await response.json()).ready === true)
    .catch(() => false);
}
