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
