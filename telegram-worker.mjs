export function attempt(times, now, last = times.at(-1) ?? -15000) {
  const recent = times.filter(time => time > now - 600000);
  const wait = Math.max(0, last + 15000 - now);
  recent.push(now);
  if (recent.length > 15) return {times:[], until:now + 86400000};
  if (wait <= 0) return {times:recent, until:now};
  return {times:recent, until:now + wait};
}

export class OrderLimit {
  constructor(ctx) {
    this.storage = ctx.storage;
  }
  async fetch() {
    const now = Date.now();
    const previous = await this.storage.get('limit');
    if (previous?.blockedUntil > now) return Response.json({until:previous.blockedUntil});
    const next = attempt(previous?.times || [], now, previous?.last);
    const blockedUntil = next.times.length ? 0 : next.until;
    await this.storage.put('limit', {times:next.times, blockedUntil, last:next.until === now ? now : previous?.last ?? 0});
    await this.storage.setAlarm(blockedUntil || now + 600000);
    return Response.json({until:next.until});
  }
  async alarm() {
    await this.storage.deleteAll();
  }
}

export default {
  async fetch(request, env) {
    const fail = status => Response.json({ok:false}, {status});
    if (new URL(request.url).pathname === "/api/order" && request.method === "GET") return Response.json({ready:Boolean(env.BOT_TOKEN && env.CHAT_ID)}, {headers:{"Cache-Control":"no-store"}});
    if (new URL(request.url).pathname !== '/api/order' || request.method !== 'POST') return fail(405);
    if (request.headers.get('Origin') !== 'https://usprintstudio.ru' ||
        request.headers.get('X-US-Order') !== '1') return fail(403);
    if (!env.BOT_TOKEN || !env.CHAT_ID) return fail(503);
    if (Number(request.headers.get('Content-Length')) > 12000000) return fail(413);
    try {
      const ip = request.headers.get('CF-Connecting-IP');
      if (!ip || !env.LIMITS) return fail(503);
      const limiter = env.LIMITS.get(env.LIMITS.idFromName(ip));
      const {until} = await (await limiter.fetch('https://limit/')).json();
      const retry = Math.ceil((until - Date.now()) / 1000);
      if (retry > 0) return Response.json({ok:false}, {status:429,headers:{'Retry-After':String(retry)}});
      const data = await request.formData();
      const user = data.get('username');
      const photos = data.getAll('photo');
      const labels = data.getAll('label');
      if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(user || '') ||
          !photos.length || photos.length > 10 || labels.length !== photos.length) return fail(400);
      const body = new FormData();
      body.set('chat_id', env.CHAT_ID);
      const caption = (photos.length === 1 ? 'Здравствуйте! Хочу заказать футболку с этим принтом.' :
        'Здравствуйте! Хочу заказать изделие с данным дизайном 🙏') +
        '\n' + labels.join('\n') + '\nОтветить @' + user;
      const media = [];
      for (const [i,file] of photos.entries()) {
        if (file.type !== 'image/jpeg' || file.size > 2000000 ||
            !/^[А-Яа-яЁёA-Za-z0-9 №×/.-]{1,60}$/u.test(labels[i])) return fail(400);
        const key = 'photo'+i;
        body.append(key,file,key+'.jpg');
        media.push({type:'photo',media:'attach://'+key,caption:i === 0 ? caption : undefined});
      }
      if (photos.length === 1) body.set('caption',caption);
      else body.set('media',JSON.stringify(media));
      const method = photos.length === 1 ? 'sendPhoto' : 'sendMediaGroup';
      const response = await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',body});
      const result = await response.json();
      if (!result.ok || [result.result].flat().filter(m => m?.photo?.length).length !== photos.length) return fail(502);
      return Response.json({ok:true});
    } catch {
      return fail(502);
    }
  }
};
