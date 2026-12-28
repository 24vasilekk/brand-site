(() => {
  const get = id => document.getElementById(id);
  const deadline = Date.parse('2027-01-14T00:00:00+03:00');
  const greeting = 'Здравствуйте! Хочу заказать изделие с данным дизайном 🙏';

  const money = value => value.toLocaleString('ru-RU') + ' ₽';
  const shareCart = setupOrder(get("share-order"), get("send"), get("share-status"));
  function prepare() {
    const items = [...cart].map(([item,qty]) => ({image:item.image,name:item.name+" × "+qty}));
    shareCart(get("order-actions").hidden ? [] : items, greeting, get("send").dataset.message);
  }
  function tick() {
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    if (seconds <= 0) {
      get('promo').hidden = true;
      clearInterval(timer);
      return;
    }
    const parts = [86400, 3600, 60, 1].map((unit, i) =>
      String(Math.floor(seconds / unit) % [100, 24, 60, 60][i]).padStart(2, '0'));
    get('clock').textContent = parts.join(' : ') + ' · до 14 января';
  }
  const timer = setInterval(tick, 1000);
  tick();
  get('ball').onclick = event => {
    const button = event.currentTarget;
    button.animate([{scale:1},{scale:1.16},{scale:0,opacity:0}], {
      duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240
    }).finished.then(() => button.hidden = true);
  };
  get('burger').onclick = () => {
    get('links').hidden = !get('links').hidden;
    get('burger').setAttribute('aria-expanded', String(!get('links').hidden));
  };
  get('links').onclick = () => get('burger').click();

  const asset = id => "/assets/pick/" + id + ".webp";
  const names = ["Футболка белая","Футболка чёрная","Футболка розовая","Футболка шоколадная","Футболка молочная","Футболка серая","Футболка меланж","Футболка графит","Худи белое","Худи чёрное","Худи шоколадное","Худи графит","Худи серое","Свитшот белый","Свитшот чёрный","Свитшот розовый","Свитшот шоколадный"];
  // Обычная и акционная цена. Для свитшотов прайс пока не указан.
  const rates = [
    [3300,2800], [3300,2800], [3600,3000], [3600,3000],
    [3600,3000], [3600,3000], [3900,3300], [3600,3000],
    [5500,4600], [5500,4600], [5500,4600], [5500,4600], [6100,5200]
  ];
  const shirts = names.map((title,i) => ({name: title + " №" + (i+1), image: asset("wear-"+(i+1)), rate: rates[i]}));
  const prints = Array.from({length:14}, (_,i) => ({name:"Дизайн №"+(i+1), image:asset("art-"+(i+1))}));
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("us-pick-v2") || "{}") || {}; } catch {}
  const cart = new Map();
  function update() {
    let total = 0;
    const lines = [];
    get('items').replaceChildren();
    for (const [item, qty] of cart) {
      total += qty;
      const line = document.createElement('p');
      line.textContent = item.name + ' × ' + qty;
      lines.push(line.textContent);
      const preview = document.createElement("img");
      preview.src = item.image;
      preview.alt = item.name;
      line.prepend(preview);
      const remove = document.createElement('button');
      remove.textContent = 'Убрать';
      remove.onclick = () => item.change(-1);
      line.append(remove);
      get('items').append(line);
    }
    try {
      localStorage.setItem('us-pick-v2', JSON.stringify(Object.fromEntries(
        Array.from(cart, ([item, qty]) => [item.name, qty])
      )));
    } catch {}
    const selected = shirts.filter(item => cart.has(item));
    const pieces = selected.reduce((n,item) => n + cart.get(item),0);
    const designs = total - pieces;
    if (pieces && selected.every(item => item.rate)) {
      const promo = Date.now() < deadline;
      const pair = pieces === 2 && cart.size - selected.length === 2 &&
        selected.every(item => item.name.startsWith("Футболка"));
      const base = selected.reduce((n,item) => n + item.rate[0] * cart.get(item),0);
      let sum = base;
      const price = document.createElement("div");
      price.className = "bag-price";
      if (promo) {
        sum = selected.reduce((n,item) => n + item.rate[1] * cart.get(item),0);
        if (pair) sum -= 600;
        const old = document.createElement("s");
        old.textContent = money(base);
        price.append(old, " Скидка " + Math.round(100 * (base - sum) / base) + "%");
      }
      const final = document.createElement("strong");
      final.textContent = "Итого " + money(sum);
      price.append(final);
      get("items").append(price);
      lines.push(final.textContent);
    } else if (pieces) {
      get("items").append("Стоимость свитшота уточним в Telegram");
    }
    get('count').textContent = total;
    get('order-actions').hidden = !pieces || !designs;
    if (pieces && !designs) get('items').append('Выберите дизайн для вещи');
    if (total && !pieces) get('items').append('Добавьте вещь для заказа');
    if (!total) get('items').textContent = 'Корзина пока пуста';
    get("send").dataset.message = [greeting, ...lines].join("\n");
    if (get('bag').open) prepare();
  }
  document.querySelectorAll('.rail').forEach((rail, index) => {
    for (const item of index ? prints : shirts) {
      const card = document.createElement('article');
      card.innerHTML = '<button class="photo"><img alt=""></button><div class="controls"><button class="minus" data-step="-1">−</button><span></span><button data-step="1">+</button></div>';
      const photo = card.querySelector('.photo');
      const img = photo.firstChild;
      img.src = item.image;
      img.alt = item.name;
      img.loading = 'lazy';
      if (index) photo.replaceWith(img);
      else photo.onclick = () => {
        const detail = photo.classList.toggle('zoom');
        if (item.detail) {
          img.src = detail ? item.detail : item.image;
          photo.style.setProperty('--scale', 1);
        }
        photo.setAttribute('aria-pressed', String(detail));
      };
      item.change = step => {
        const qty = Math.max(0, (cart.get(item) || 0) + step);
        if (qty) cart.set(item, qty);
        else cart.delete(item);
        card.querySelector('span').textContent = item.name.slice(item.name.indexOf("№")) + (qty ? ' × ' + qty : '');
        card.querySelector('.minus').disabled = !qty;
        if (step) update();
      };
      card.querySelectorAll('[data-step]').forEach(button => {
        const step = Number(button.dataset.step);
        button.setAttribute('aria-label', (step > 0 ? 'Добавить ' : 'Убрать ') + item.name);
        button.onclick = () => item.change(step);
      });
      item.change(Number.isSafeInteger(saved[item.name]) ? saved[item.name] : 0);
      if (index) card.firstChild.className = "print-image";
      rail.append(card);
    }
    const pager = document.createElement('div');
    pager.className = 'pager';
    rail.after(pager);
    for (const direction of [-1,1]) {
      const button = document.createElement('button');
      button.textContent = direction < 0 ? 'Назад' : 'Дальше';
      button.onclick = () => rail.scrollBy({left:direction * (rail.children[1].offsetLeft - rail.children[0].offsetLeft),behavior:'smooth'});
      pager.append(button);
    }
  });
  update();
  document.querySelectorAll('.basket').forEach(button => button.onclick = () => {
    update();
    get('bag').showModal();
    prepare();
  });
  get('dismiss').onclick = () => get('bag').close();
})();
