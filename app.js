const g=id=>document.getElementById(id);
// Un producto está agotado si lo marcaste manualmente, o si controlas unidades y llegaron a 0
function estaAgotado(p){ return p.stock==='agotado' || (typeof p.cantidad==='number' && p.cantidad<=0); }
const STOCK_BAJO=1; // avisar cuando quede esta cantidad de unidades o menos
function stockBajo(p){ return !estaAgotado(p) && typeof p.cantidad==='number' && p.cantidad<=STOCK_BAJO; }
// Un producto se OCULTA de la tienda cuando sus unidades llegan a 0 (vuelve solo al añadir stock). En el panel siempre se ve.
function estaOculto(p){ return p.oculto===true || (typeof p.cantidad==='number' && p.cantidad<=0); }
const fmt=n=>'$'+n.toLocaleString('es-CO');
// Escapar HTML para prevenir XSS en textos de clientes (comentarios, reseñas)
// Llamada a una función del servidor que solo puede usar el administrador (manda su inicio de sesión)
async function fetchAdmin(url,opts){
  opts=Object.assign({},opts||{}); const h=Object.assign({},opts.headers||{});
  try{ const u=window.firebase&&firebase.auth&&firebase.auth().currentUser; if(u) h.Authorization='Bearer '+await u.getIdToken(); }catch(e){}
  opts.headers=h; return fetch(url,opts);
}
function escHtml(s){
  if(s===null||s===undefined)return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
const SHEET_URL='https://script.google.com/macros/s/AKfycbxABFBCg7p0ocZdnoR4klAQSyfofPv7dZ1TsBvnP6L1bo2g9OYjRHoOxzDN4R4l1zr-/exec';
const CATALOGO_URL='https://script.google.com/macros/s/AKfycbzAqFU6wgs8tm0LvHh9R9wely5XwMYftMzOtue-W7TGl39-JNyN2Tn4rPQt0kNPyirXBQ/exec';

// ══ FIREBASE ══
const firebaseConfig={apiKey:"AIzaSyAhIgmilAz_pAbfEZE2-0pbWYpRIxsgJWk",authDomain:"artemisa-beauty.firebaseapp.com",projectId:"artemisa-beauty",storageBucket:"artemisa-beauty.firebasestorage.app",messagingSenderId:"596884326781",appId:"1:596884326781:web:4238d59b755e9903dce414"};
firebase.initializeApp(firebaseConfig);
const fdb=firebase.firestore();
// En redes móviles lentas o con proxy, Firestore cambia solo a un modo de conexión más estable
try{ fdb.settings({experimentalAutoDetectLongPolling:true,merge:true}); }catch(e){}

// ══ FOTOS LIVIANAS ══
// Pide la foto ya reducida y en formato WebP (mucho más liviana). Si ese servicio falla,
// la foto se carga igual desde el link original (data-osrc).
function miniatura(url,ancho){
  if(!url||typeof url!=='string'||!/^https?:\/\//.test(url)) return url;
  if(/images\.weserv\.nl/.test(url)) return url;
  if(/\.gif(\?|&|#|$)/i.test(url)) return url; // GIF animado: se deja tal cual para que se mueva
  if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return url; // vista previa local
  return 'https://images.weserv.nl/?url='+encodeURIComponent(url)+'&w='+ancho+'&fit=inside&we&output=webp&q=80';
}
function imgAttrs(url,ancho){
  const s=miniatura(url,ancho);
  return `src="${s}"`+(s!==url?` data-osrc="${String(url).replace(/"/g,'&quot;')}"`:'');
}
// Si la versión liviana falla, usar la original (una sola vez)
function imgFallback(img){
  const o=img.getAttribute('data-osrc');
  if(o && img.getAttribute('src')!==o && !img.dataset.fb){ img.dataset.fb='1'; img.src=o; return true; }
  return false;
}

// ══ CONFIG EMAILJS ══
const EMAILJS_CONFIG={
  publicKey:'SJG7q7kqEVOUlWRPN',
  serviceId:'service_xhneu62',
  templatePedido:'template_e78ll0l',
  templateEstado:'template_j5dagv3',
  templateNewsletter:'' // ← Pega aquí el ID de tu plantilla de newsletter (ej: template_xxxx) para enviar correos masivos
};
// EmailJS ahora carga sin frenar la página: se inicia la primera vez que se usa
let _ejsListo=false;
function asegurarEmailJS(){
  if(!window.emailjs) return false;
  if(!_ejsListo){ try{ emailjs.init(EMAILJS_CONFIG.publicKey); _ejsListo=true; }catch(e){ console.error('EmailJS init:',e); return false; } }
  return true;
}
asegurarEmailJS();

// Correos del dueño que reciben el aviso de pedido nuevo
const ADMIN_NOTIF_EMAILS=['jeison72@hotmail.es','contactoartemisajyc@gmail.com'];
async function enviarCorreoPedidoNuevo(datos){
  if(!asegurarEmailJS())return;
  for(const dest of ADMIN_NOTIF_EMAILS){
    try{
      await emailjs.send(EMAILJS_CONFIG.serviceId,EMAILJS_CONFIG.templatePedido,{
        cliente:datos.nombre,
        telefono:datos.telefono,
        email:dest,
        correo_cliente:datos.email||'No proporcionado',
        direccion:datos.direccion,
        productos:datos.productos,
        total:datos.total
      });
    }catch(e){console.error('Error correo pedido a '+dest+':',e);}
  }
}

async function enviarCorreoEstado(email,cliente,estado,mensaje,productos,total){
  if(!email||!asegurarEmailJS())return;
  try{
    await emailjs.send(EMAILJS_CONFIG.serviceId,EMAILJS_CONFIG.templateEstado,{
      email,cliente,estado,mensaje:mensaje||'',
      productos:productos||'',
      total:total||''
    });
  }catch(e){console.error('Error correo estado:',e);}
}

// Tarjetas grises que brillan mientras llegan los productos (en vez de productos de ejemplo)
function tarjetasEsqueleto(n){
  return Array.from({length:n},()=>'<div class="sk-card" aria-hidden="true"><div class="sk-img"></div><div class="sk-body"><div class="sk-line w40"></div><div class="sk-line"></div><div class="sk-line w60"></div></div></div>').join('');
}
function pintarProductos(){
  nextId=Math.max(...products.map(p=>p.id||0),0)+1;
  renderStoreGrid(currentCat||'Todos');renderDestacados();renderCatFilters();renderAdminTable();updateDash();escanearImagenes();
  updateBrandFilters();updateSubcatFilters();checkProductUrl();
}
function conTiempoLimite(promesa,ms){
  return Promise.race([promesa,new Promise((_,rej)=>setTimeout(()=>rej(new Error('Tiempo de espera agotado')),ms))]);
}
// Carga de productos:
//  • En la tienda se muestra AL INSTANTE lo último guardado en el celular (aunque tenga días)
//    y se actualiza por detrás desde Firebase. Los precios igual se validan en el servidor al pagar.
//  • Si Firebase no responde, reintenta solo (3 veces) en vez de dejar la tienda vacía.
//  • En el panel se mantiene la regla de antes (caché de máximo 5 minutos) para no editar datos viejos.
async function cargarProductosFirebase(){
  const esTienda=!!g('btn-cuenta');
  let cacheTxt=null, mostrado=false;
  try{
    cacheTxt=localStorage.getItem('ab_productos_cache');
    const edad=Date.now()-parseInt(localStorage.getItem('ab_productos_cache_time')||'0',10);
    const limite=esTienda?7*24*3600*1000:5*60000;
    if(cacheTxt&&edad<limite){
      products=JSON.parse(cacheTxt); _cargandoProds=false; pintarProductos(); mostrado=true;
      if(edad<5*60000) return; // reciente: no gastar lecturas de Firebase
    }
  }catch(e){}
  for(let intento=1;intento<=3;intento++){
    try{
      const snap=await conTiempoLimite(fdb.collection('productos').get(),9000);
      if(!snap.empty){
        const nuevos=snap.docs.map(d=>({...d.data()}));
        const txt=JSON.stringify(nuevos);
        try{ localStorage.setItem('ab_productos_cache',txt); localStorage.setItem('ab_productos_cache_time',String(Date.now())); }catch(e){}
        _cargandoProds=false;
        if(!mostrado||txt!==cacheTxt){ products=nuevos; pintarProductos(); } // solo repinta si algo cambió
      }else{ _cargandoProds=false; if(!mostrado){ products=[]; pintarProductos(); } }
      return;
    }catch(e){
      console.error('Firebase error (intento '+intento+'):',e);
      if(intento<3) await new Promise(r=>setTimeout(r,1500*intento));
    }
  }
  _cargandoProds=false;
  if(!mostrado){
    avisoSinConexion();
    if(!esTienda) showToast('No se pudieron cargar los productos. Toca 🔄 Recargar antes de editar.','error');
  }
}
function avisoSinConexion(){
  const msg='<div style="grid-column:1/-1;text-align:center;padding:50px 20px;color:var(--gray)"><div style="font-size:34px;margin-bottom:10px">📶</div><div style="font-size:15px;margin-bottom:16px">La conexión está lenta y no pudimos cargar los productos.</div><button class="btn-primary" style="border:none;cursor:pointer" onclick="_cargandoProds=true;renderDestacados();renderStoreGrid(currentCat||\'Todos\');cargarProductosFirebase()">Reintentar</button></div>';
  ['destacados-grid','store-grid'].forEach(id=>{ const el=g(id); if(el) el.innerHTML=msg; });
}
function limpiarCacheProductos(){
  try{
    localStorage.removeItem('ab_productos_cache');
    localStorage.removeItem('ab_productos_cache_time');
  }catch(e){}
}
async function guardarProductoFirebase(prod){
  try{await fdb.collection('productos').doc(String(prod.id)).set(prod);limpiarCacheProductos();}
  catch(e){showToast('Error guardando: '+e.message,'error')}
}
async function borrarProductoFirebase(id){
  try{await fdb.collection('productos').doc(String(id)).delete();limpiarCacheProductos();}
  catch(e){console.error('Error borrando:',e)}
}
async function guardarContenidoFirebase(){
  const gv=id=>g(id)?.value||'';
  const d={tag:gv('c-tag'),title:gv('c-title'),desc:gv('c-desc'),btn1:gv('c-btn1'),btn2:gv('c-btn2'),aboutSub:gv('c-about-sub'),aboutDesc:gv('c-about-desc'),s1n:gv('c-s1n'),s1l:gv('c-s1l'),s2n:gv('c-s2n'),s2l:gv('c-s2l'),s3n:gv('c-s3n'),s3l:gv('c-s3l'),s4n:gv('c-s4n'),s4l:gv('c-s4l'),heroMedia:gv('c-hero-media'),aboutMedia:gv('c-about-media')};
  try{await fdb.collection('config').doc('contenido').set(d);showToast('Guardado en la nube ✓','success')}
  catch(e){showToast('Error al guardar','error')}
}
async function cargarContenidoFirebase(){
  try{
    const doc=await fdb.collection('config').doc('contenido').get();
    if(!doc.exists)return;
    const d=doc.data();
    const map={'c-tag':'tag','c-title':'title','c-desc':'desc','c-btn1':'btn1','c-btn2':'btn2','c-about-sub':'aboutSub','c-about-desc':'aboutDesc','c-s1n':'s1n','c-s1l':'s1l','c-s2n':'s2n','c-s2l':'s2l','c-s3n':'s3n','c-s3l':'s3l','c-s4n':'s4n','c-s4l':'s4l'};
    Object.entries(map).forEach(([id,key])=>{if(g(id)&&d[key])g(id).value=d[key]});
    if(d.heroMedia){if(g('c-hero-media'))g('c-hero-media').value=d.heroMedia;aplicarHeroMedia(d.heroMedia);}
    if(d.aboutMedia){if(g('c-about-media'))g('c-about-media').value=d.aboutMedia;aplicarAboutMedia(d.aboutMedia);}
    // En el panel, refleja los campos en la vista previa; en la tienda, pinta directo desde Firebase (sin borrar lo que venga vacío)
    if(g('c-s1n')) applyContent(); else pintarContenidoTienda(d);
  }catch(e){console.error('Error contenido:',e)}
}
async function guardarColoresFirebase(){
  aplicarColores();
  const c1=g('cfg-color1')?.value||'#b5516a',c2=g('cfg-color2')?.value||'#c9a96e';
  try{await fdb.collection('config').doc('colores').set({color1:c1,color2:c2});showToast('Colores guardados ✓','success')}
  catch(e){showToast('Error al guardar colores','error')}
}

// ══ CONFIG DE ENVÍOS ══
function renderEnviosConfig(){
  const cont=g('cfg-envios-lista');if(!cont)return;
  if(g('cfg-envio-gratis'))g('cfg-envio-gratis').value=ENVIO_GRATIS_DESDE||0;
  cont.innerHTML=Object.keys(COSTOS_ENVIO).map(d=>`
    <div style="display:flex;align-items:center;gap:6px">
      <span style="font-size:11px;flex:1;color:var(--gray)">${d}</span>
      <input type="number" value="${COSTOS_ENVIO[d]}" data-depto="${d}" class="cfg-envio-input" style="width:90px;border:1px solid var(--border);padding:6px 8px;font-size:12px">
    </div>`).join('');
}

async function guardarEnviosFirebase(){
  // Leer los inputs
  document.querySelectorAll('.cfg-envio-input').forEach(inp=>{
    const d=inp.getAttribute('data-depto');
    COSTOS_ENVIO[d]=parseInt(inp.value)||0;
  });
  ENVIO_GRATIS_DESDE=parseInt(g('cfg-envio-gratis').value)||0;
  try{
    await fdb.collection('config').doc('envios').set({costos:COSTOS_ENVIO,gratisDesde:ENVIO_GRATIS_DESDE});
    showToast('Costos de envío guardados ✓','success');
  }catch(e){showToast('Error al guardar envíos','error')}
}

async function cargarEnviosFirebase(){
  try{
    const d=await fdb.collection('config').doc('envios').get();
    if(d.exists){
      const data=d.data();
      if(data.costos){
        // Migrar nombres antiguos (ej. "Antioquia (Medellín)") a los limpios nuevos
        const limpio={};
        for(const k in data.costos){
          let n=k.replace(/\s*\(.*\)\s*$/,'').trim();
          const ren={'Bogotá':'Bogotá D.C.','Valle':'Valle del Cauca','N. de Santander':'Norte de Santander','San Andrés':'San Andrés y Providencia'};
          limpio[ren[n]||n]=data.costos[k];
        }
        COSTOS_ENVIO=Object.assign({},COSTOS_ENVIO_DEFAULT,limpio);
      }
      if(typeof data.gratisDesde==='number')ENVIO_GRATIS_DESDE=data.gratisDesde;
    }
  }catch(e){}
}
async function cargarColoresFirebase(){
  try{
    const doc=await fdb.collection('config').doc('colores').get();
    if(!doc.exists)return;
    const {color1,color2}=doc.data();
    if(g('cfg-color1'))g('cfg-color1').value=color1;
    if(g('cfg-color2'))g('cfg-color2').value=color2;
    document.documentElement.style.setProperty('--primary',color1);
    document.documentElement.style.setProperty('--gold',color2);
  }catch(e){console.error('Error colores:',e)}
}

// ══ DATOS ══
const EMOJIS=['✨','💄','🧴','🧖','💆','👁️','🌸','🚿','🎨','🌺','💅','🪞','🧼','💊','🌿','🍃','💋','🎀','🫧','🩷'];
let products=[]; // se llenan desde Firebase (antes había productos de ejemplo que se veían mientras cargaba)
let _cargandoProds=true;
let nextId=9,editId=null,selEmoji='✨',cart=[],photoMode='file',currentImg=null,currentCat='Todos';

// ══ TIENDA ══
function imgHtml(p){
  const onload="this.classList.add('visible');var c=this.closest('.card-img');if(c)c.classList.add('cargada')";
  if(p.img&&p.img.startsWith('http'))return`<img ${imgAttrs(p.img,520)} loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover" onload="${onload}" onerror="imgRetry(this)"><span style="display:none;width:100%;height:100%;align-items:center;justify-content:center;font-size:72px">${p.emoji||'✨'}</span>`;
  if(p.img&&p.img.startsWith('data'))return`<img src="${p.img}" loading="lazy" style="width:100%;height:100%;object-fit:cover" onload="${onload}">`;
  return`<span style="font-size:72px">${p.emoji||'✨'}</span>`;
}
// Reintenta cargar una foto hasta 2 veces (por fallos de red al recargar) antes de mostrar el emoji
function imgRetry(img){
  if(imgFallback(img)) return; // la versión liviana falló: cargar la original
  const n=(parseInt(img.dataset.try||'0',10)+1);
  img.dataset.try=String(n);
  if(n<=2){
    let base=img.getAttribute('data-osrc');
    if(!base){ base=img.getAttribute('src')||''; img.setAttribute('data-osrc',base); }
    setTimeout(()=>{ try{ img.src=''; img.src=base; }catch(e){} }, 700*n);
  }else{
    img.style.display='none';
    const sib=img.nextElementSibling; if(sib) sib.style.display='flex';
    const c=img.closest('.card-img'); if(c)c.classList.add('cargada');
  }
}
let currentBrand='Todas', currentSubcat='Todos';

// Marca como visibles las fotos que ya estaban en caché (para que no queden invisibles)
function marcarImagenesCargadas(){
  document.querySelectorAll('.card-img-inner img').forEach(im=>{
    const revelar=()=>{im.classList.add('visible');const c=im.closest('.card-img');if(c)c.classList.add('cargada');};
    if(im.complete && im.naturalWidth>0){ revelar(); }
    else if(!im.dataset.rvb){ im.dataset.rvb='1'; im.addEventListener('load',revelar); im.addEventListener('error',revelar); }
  });
  // Red de seguridad: si alguna imagen queda escondida, mostrarla tras 3.5s (evita tener que recargar)
  clearTimeout(window._imgFail);
  window._imgFail=setTimeout(()=>{document.querySelectorAll('.card-img-inner img:not(.visible)').forEach(im=>{im.classList.add('visible');const c=im.closest('.card-img');if(c)c.classList.add('cargada');});},3500);
}
// Animación de aparición de textos/tarjetas al bajar la página
let _revObs=null;
function activarReveal(){
  const sel='.section-eyebrow,.section-title,.about-text,.about h2,.about p,.newsletter h2,.newsletter p,.product-card,.review-card';
  // Sin soporte de sensor: mostrar todo de una (nunca ocultar)
  if(!('IntersectionObserver' in window)){ document.querySelectorAll(sel).forEach(el=>el.classList.add('reveal','in')); return; }
  if(!_revObs){
    _revObs=new IntersectionObserver((ents)=>{
      ents.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); _revObs.unobserve(e.target); } });
    },{threshold:0.1, rootMargin:'0px 0px -30px 0px'});
  }
  const vh=window.innerHeight||document.documentElement.clientHeight||800;
  document.querySelectorAll(sel).forEach(el=>{
    if(!el.classList.contains('reveal')){
      el.classList.add('reveal');
      // Tarjetas de producto: aparecen en cascada (una tras otra en la fila)
      if((el.classList.contains('product-card')||el.classList.contains('review-card')) && el.parentNode){
        const i=Array.prototype.indexOf.call(el.parentNode.children,el);
        el.style.setProperty('--d',((i%4)*80)+'ms');
      }
      const r=el.getBoundingClientRect();
      // Si ya está visible en pantalla al cargar: mostrarlo de una (mismo frame, sin parpadeo)
      if(r.top < vh*0.95 && r.bottom > -40){ el.classList.add('in'); }
      else { _revObs.observe(el); }
    }
  });
  // Red de seguridad: todo lo que esté EN PANTALLA (o arriba) se muestra sí o sí.
  // Lo que está más abajo se queda esperando para animarse cuando el cliente baje.
  clearTimeout(window._revFail);
  let vueltas=0;
  const revisar=()=>{
    const alto=window.innerHeight||800; let quedan=0;
    document.querySelectorAll('.reveal:not(.in)').forEach(el=>{
      if(el.getBoundingClientRect().top < alto || vueltas>=40){ el.classList.add('in'); try{_revObs.unobserve(el)}catch(e){} }
      else quedan++;
    });
    vueltas++;
    if(quedan>0) window._revFail=setTimeout(revisar,1500);
  };
  window._revFail=setTimeout(revisar,1400);
}

// Números de las estadísticas: cuentan hacia arriba al aparecer
function animarStats(){
  const box=document.querySelector('.stats');
  if(!box||!('IntersectionObserver' in window)) return;
  const io=new IntersectionObserver(ents=>{
    if(!ents.some(e=>e.isIntersecting)) return;
    io.disconnect();
    box.querySelectorAll('.stat-num').forEach(contarNumero);
  },{threshold:0.3});
  io.observe(box);
}
function contarNumero(el){
  const txt=(el.textContent||'').trim();
  const m=txt.match(/^(\D*?)(\d[\d.,]*)(.*)$/); if(!m) return;
  const pre=m[1], num=m[2], suf=m[3];
  let meta, dec=0, miles=false;
  if(/^\d{1,3}([.,]\d{3})+$/.test(num)){ meta=parseInt(num.replace(/[.,]/g,''),10); miles=true; }
  else { const s=num.replace(',','.'); meta=parseFloat(s); dec=(s.split('.')[1]||'').length; }
  if(!isFinite(meta)||meta<=0) return;
  const dur=1400, t0=performance.now(); let escrito=el.textContent;
  const f=v=> miles ? Math.round(v).toLocaleString('es-CO') : v.toFixed(dec);
  const paso=t=>{
    if(el.textContent!==escrito) return; // el panel cambió el texto: no lo pisamos
    const p=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-p,3);
    escrito = p<1 ? pre+f(meta*e)+suf : txt;
    el.textContent=escrito;
    if(p<1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

// Menú con efecto vidrio al bajar (solo en la tienda)
window.addEventListener('load',()=>{
  if(!g('btn-cuenta')) return;
  const nav=document.querySelector('nav'); if(!nav) return;
  let pend=false;
  const upd=()=>{ pend=false; nav.classList.toggle('scrolled',(window.scrollY||0)>10); };
  window.addEventListener('scroll',()=>{ if(!pend){ pend=true; requestAnimationFrame(upd); } },{passive:true});
  upd();
  animarStats();
});

function cardHtml(p){
  const ago=estaAgotado(p);
  return `
    <div class="product-card" onclick="${ago?'':('openProductDetail('+p.id+')')}" style="${ago?'opacity:.65':''}">
      ${ago?'<div class="card-badge" style="background:#888">❌ Agotado</div>':(p.stock==='preventa'?'<div class="card-badge" style="background:#d4930a">⏳ Preventa</div>':(p.badge?`<div class="card-badge ${p.badge}">${p.badge}</div>`:''))}
      <div class="card-img"><div class="card-img-inner">${imgHtml(p)}</div></div>
      <div class="card-body">
        <div class="card-cat">${p.cat}${p.subcat?' · '+p.subcat:''}</div>
        <div class="card-name">${p.name}</div>
        <div class="card-stars">${p.stars}</div>
        <div class="card-footer">
          <div class="card-price">${(p.tamanos&&p.tamanos.length)?('Desde '+fmt(Math.min(...p.tamanos.map(t=>t.p)))):((p.oldPrice?`<span class="card-old">${fmt(p.oldPrice)}</span>`:'')+fmt(p.price))}</div>
          ${ago?'<div style="padding:6px 14px;border-radius:20px;background:#eee;color:#999;font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase">Agotado</div>':`<button class="card-add cta-guino" onclick="event.stopPropagation();addCart(${p.id})">+</button>`}
        </div>
        ${(()=>{const _pb=(p.tamanos&&p.tamanos.length)?Math.min(...p.tamanos.map(t=>t.p)):p.price;return(!ago&&_pb>50000)?`<div class="card-cuota">o 3 cuotas de <b>${fmt(Math.ceil(_pb/3))}</b></div>`:'';})()}
      </div>
    </div>`;
}

function renderDestacados(){
  const grid=g('destacados-grid');if(!grid)return;
  if(!products.length && _cargandoProds){ grid.innerHTML=tarjetasEsqueleto(4); return; }
  const visibles=products.filter(p=>!estaOculto(p));
  const enStock=visibles.filter(p=>!estaAgotado(p));
  // 1) Destacados que SÍ hay en stock (los agotados no ocupan lugar)
  let dest=visibles.filter(p=>p.destacado && !estaAgotado(p)).slice(0,4);
  // 2) Si faltan para llegar a 4, rellenar con otros buenos productos en stock
  if(dest.length<4){
    const extra=enStock.filter(p=>!dest.includes(p)).slice(0,4-dest.length);
    dest=dest.concat(extra);
  }
  // 3) Si aún faltan (inventario muy pequeño), completar con lo que haya
  if(dest.length<4){
    const resto=visibles.filter(p=>!dest.includes(p)).slice(0,4-dest.length);
    dest=dest.concat(resto);
  }
  dest=dest.slice(0,4);
  grid.innerHTML=dest.length?dest.map(cardHtml).join(''):`<p style="grid-column:1/-1;text-align:center;padding:60px;color:var(--gray)">Aún no hay productos</p>`;
  marcarImagenesCargadas();activarReveal();
}

function verCatalogoCompleto(){
  g('vista-destacados').style.display='none';
  g('vista-catalogo').style.display='block';
  renderStoreGrid('Todos');
  document.getElementById('catalogo').scrollIntoView({behavior:'smooth'});
}
function volverInicio(){
  g('vista-catalogo').style.display='none';
  g('vista-destacados').style.display='block';
  renderDestacados();
  document.getElementById('inicio').scrollIntoView({behavior:'smooth'});
  // Mostrar el banner también al volver al inicio
  if(typeof _promo!=='undefined' && _promo.activo && _promo.imagen) setTimeout(mostrarPromoBanner,300);
}

function renderStoreGrid(cat){
  currentCat=cat;
  if(!g('store-grid'))return;
  if(!products.length && _cargandoProds){ g('store-grid').innerHTML=tarjetasEsqueleto(8); return; }
  let list=(cat==='Todos'?[...products]:products.filter(p=>p.cat===cat)).filter(p=>!estaOculto(p));
  if(currentBrand&&currentBrand!=='Todas')list=list.filter(p=>p.brand&&p.brand.toLowerCase().includes(currentBrand.toLowerCase()));
  if(currentSubcat&&currentSubcat!=='Todos'){
    // "Buscar por necesidad": busca en subcategoría, nombre, descripción y ficha (sin tildes, singular/plural)
    const terms=normTxt(currentSubcat).split(' ').filter(Boolean);
    const coincide=(hay,t)=>hay.includes(t)||(t.length>3&&t.endsWith('s')&&hay.includes(t.slice(0,-1)))||(t.length>2&&hay.includes(t+'s'));
    list=list.filter(p=>{const hay=normTxt([p.subcat,p.name,p.cat,p.brand,p.desc,p.ficha].filter(Boolean).join(' '));return terms.every(t=>coincide(hay,t));});
  }
  g('store-grid').innerHTML=list.length?list.map(cardHtml).join(''):`<p style="grid-column:1/-1;text-align:center;padding:60px;color:var(--gray)">No hay productos en esta categoría</p>`;
  marcarImagenesCargadas();activarReveal();
}
// Une las categorías guardadas en el panel + cualquier categoría que aparezca en un producto
function categoriasVisibles(){
  const base=(typeof categorias!=='undefined'&&categorias.length?categorias:['Skincare','Maquillaje','Cabello','Corporal']).slice();
  const todas=base.slice();
  try{
    (typeof products!=='undefined'?products:[]).forEach(p=>{
      if(p&&p.cat&&!(typeof estaOculto==='function'&&estaOculto(p))){
        if(!todas.some(x=>(x||'').toLowerCase()===(p.cat||'').toLowerCase())) todas.push(p.cat);
      }
    });
  }catch(e){}
  return todas;
}
// Pinta los chips de categoría de la tienda (se actualiza solo con lo que vayas agregando)
function renderCatFilters(){
  const f=g('cat-filters');if(!f)return;
  const act=(f.querySelector('.cat-btn.active')||{}).textContent;
  const cats=categoriasVisibles();
  f.innerHTML=`<button class="cat-btn" onclick="filterCat('Todos',this)">Todos</button>`+
    cats.map(c=>`<button class="cat-btn" onclick="filterCat('${String(c).replace(/'/g,"\\'")}',this)">${c}</button>`).join('');
  const target=(act||'Todos').trim();
  let hit=false;
  f.querySelectorAll('.cat-btn').forEach(b=>{if(b.textContent.trim()===target){b.classList.add('active');hit=true;}});
  if(!hit){const first=f.querySelector('.cat-btn');if(first)first.classList.add('active');}
}
function filterCat(cat,btn){
  document.querySelectorAll('#cat-filters .cat-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  renderStoreGrid(cat);
}
// ── Menú lateral de categorías ──
function abrirMenuCat(){
  const list=g('cat-drawer-list');
  let html=`<a onclick="irACategoria('Todos')">Todos los productos</a>`;
  html+=(typeof categoriasVisibles==='function'?categoriasVisibles():(typeof categorias!=='undefined'?categorias:['Skincare','Maquillaje','Cabello','Corporal'])).map(c=>`<a onclick="irACategoria('${String(c).replace(/'/g,"\\'")}')">${c}</a>`).join('');
  html+=`<a class="drawer-sec" onclick="irASeccion('nosotros')">Nosotros</a>`;
  html+=`<a class="drawer-sec" onclick="irASeccion('contacto')">Contacto</a>`;
  list.innerHTML=html;
  g('cat-drawer').classList.add('open');g('cat-drawer-overlay').classList.add('open');document.body.style.overflow='hidden';
}
function cerrarMenuCat(){g('cat-drawer').classList.remove('open');g('cat-drawer-overlay').classList.remove('open');document.body.style.overflow='';}
function irASeccion(id){cerrarMenuCat();const el=document.getElementById(id);if(el)el.scrollIntoView({behavior:'smooth'});}
function irACategoria(cat){
  cerrarMenuCat();
  g('vista-destacados').style.display='none';
  g('vista-catalogo').style.display='block';
  currentBrand='Todas';currentSubcat='Todos';
  const sb=g('subcat-search');if(sb)sb.value='';const bs=g('brand-search');if(bs)bs.value='';
  document.querySelectorAll('#cat-filters .cat-btn').forEach(b=>b.classList.toggle('active',b.textContent.trim()===cat));
  renderStoreGrid(cat);
  const c=document.getElementById('catalogo');if(c)c.scrollIntoView({behavior:'smooth'});
}
function filterBrand(brand){
  currentBrand=(!brand||brand.trim()==='')?'Todas':brand.trim();
  renderStoreGrid(currentCat);
}
function filterSubcat(subcat){
  currentSubcat=(!subcat||subcat.trim()==='')?'Todos':subcat.trim();
  renderStoreGrid(currentCat);
}
function updateBrandFilters(){
  const brands=[...new Set(products.filter(p=>p.brand).map(p=>p.brand))];
  const dl=document.getElementById('brand-list');
  const row=document.getElementById('brand-filter-row');
  if(!dl)return;
  if(!brands.length){if(row)row.style.display='none';return}
  if(row)row.style.display='flex';
  dl.innerHTML=`<option value="Todas">`+brands.map(b=>`<option value="${b}">`).join('');
}
function updateSubcatFilters(){
  const subs=[...new Set(products.filter(p=>p.subcat).map(p=>p.subcat))];
  const dl=document.getElementById('subcat-list');
  const row=document.getElementById('subcat-filter-row');
  if(!dl)return;
  if(!subs.length){if(row)row.style.display='none';return}
  if(row)row.style.display='flex';
  dl.innerHTML=`<option value="Todos">`+subs.map(s=>`<option value="${s}">`).join('');
}
// Colores
const colorMap={
// Básicos
'negro':'#1a1a1a','blanco':'#F5F5F5','gris':'#808080','gray':'#808080','gris claro':'#C4C4C4','gris oscuro':'#404040',
'rojo':'#C0392B','azul':'#2980B9','verde':'#27AE60','amarillo':'#F0C030','naranja':'#E8781A','morado':'#8E44AD',
'rosa':'#E8859A','café':'#6B3A2A','cafe':'#6B3A2A','marron':'#7B3F2A','marrón':'#7B3F2A',
'dorado':'#C9A96E','plateado':'#C0C0C0','bronce':'#B08D57',
// Tonos de piel / base de maquillaje (claro a oscuro)
'porcelana':'#F5E6DC','marfil':'#F3E4D4','beige claro':'#EAD3B8','beige':'#E8C9A0','nude':'#E0B896',
'natural':'#D8B894','arena':'#D4B48C','durazno':'#F0C0A0','miel':'#D4A574','dorado medio':'#C89A5E',
'canela':'#B87F52','caramelo':'#C68642','avellana':'#A87848','almendra':'#9C6B3C','moka':'#7A4E2E',
'chocolate':'#5A3620','cacao':'#4A2C1A','café oscuro':'#3D2415','ébano':'#2E1C12',
'nude rosado':'#E4BBA8','nude beige':'#DBB595','tostado':'#B08256','bronceado':'#C08850',
// Rosas y rojos
'rosa palo':'#DDB8B8','rosa empolvado':'#D4A5A5','rosa viejo':'#C88B8B','rosa chicle':'#F080A0',
'palo de rosa':'#C99',  'coral':'#E8856A','salmón':'#FA8072','salmon':'#FA8072','fucsia':'#E040A0',
'magenta':'#CC2288','cereza':'#C02040','vino':'#800040','vino tinto':'#6B1020','borgoña':'#722F37',
'rojo cereza':'#9B1B2A','carmesí':'#960018','rubí':'#9B111E','frambuesa':'#C73E5A',
// Malvas, lilas, morados
'malva':'#C8A0B4','lila':'#C4B0D4','lavanda':'#C5B8D4','lavanda pálido':'#C5B8D4','lavanda palido':'#C5B8D4',
'violeta':'#8B5FBF','púrpura':'#7B3F98','uva':'#5E2D79','ciruela':'#8E4585',
// Azules y verdes
'azul marino':'#1A2A5A','marino':'#1A2A5A','azul cielo':'#7EC8E3','celeste':'#87CEEB','turquesa':'#40C0C0',
'aguamarina':'#7FD4C0','menta':'#98D8B0','esmeralda':'#009874','verde oliva':'#808040','oliva':'#808040',
'verde militar':'#4B5320','verde agua':'#A0D8C8','jade':'#00A86B','pino':'#2A5040',
// Beiges, cremas, tierras
'crema':'#F5ECD8','perla':'#F0EDE8','hueso':'#E8E0D0','vainilla':'#F3E5AB','trigo':'#D4B886',
'camel':'#C19A6B','taupe':'#B09080','topo':'#8B7D6B','arcilla':'#B5651D','terracota':'#C17A5A',
'ocre':'#CC7722','mostaza':'#D4A017','tierra':'#8B5A2B',
'gris lino':'#C8C4BE','beige arena':'#D4C0A0','beige rosado':'#E5C8B8',
// Tintes de cabello (gama completa)
'rubio':'#D4A840','rubio claro':'#E6C878','rubio oscuro':'#B8923C','rubio ceniza':'#C4B896','rubio dorado':'#D4AA50',
'rubio platino':'#EDE4CC','rubio miel':'#C99A4E','rubio arena':'#CDB482','rubio cobrizo':'#C87D42',
'castaño':'#5C3010','castaño claro':'#7B4520','castaño oscuro':'#3A1E0C','castaño medio':'#4E2C14',
'castaño ceniza':'#5A4636','castaño dorado':'#6B4423','castaño cobrizo':'#7A3B1E','castaño chocolate':'#3D2415',
'cobrizo':'#B8642A','cobre':'#B87333','caoba':'#6B2A1A','caoba rojizo':'#7B241C','rojo intenso':'#A01810',
'rojo fuego':'#C41E10','pelirrojo':'#B55020','platino':'#EDE4D4','platinado':'#EDE4D4',
'gris plata':'#C0C0C0','plata':'#C8C8C8','gris humo':'#8A8A8A','negro azulado':'#151828',
'negro intenso':'#0D0D0D','café natural':'#4A2E1C',
// Esmaltes vibrantes
'nude esmalte':'#E4C4B0','rosa nude':'#E8C0C0','rojo clásico':'#C41E3A','rojo pasión':'#B01030',
'negro mate':'#1C1C1C','blanco perla':'#F8F4EC','azul rey':'#1E40AF','verde neón':'#39FF14',
'amarillo neón':'#FFFF33','naranja neón':'#FF6600','rosa neón':'#FF6EC7','morado neón':'#BF00FF',
'glitter dorado':'#D4AF37','glitter plateado':'#C0C0C0','holográfico':'#D8C8E8','nacarado':'#F0E8E0'
};
// Deduce un color de piel/base a partir del nombre del tono (ej "08 Cocoa", "06 Sand", "9 Capuchino")
function tonoPielAuto(nombre){
  const n=String(nombre||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  // Palabras clave de tonos de base/piel (de más específico a más general)
  const mapa=[
    ['light neutral','#ECD4B6'],['neutral beige','#D6B088'],['neutral medium','#C49A6A'],
    ['medium beige','#DCB68C'],['medium deep','#8A5A3C'],['golden tan','#B5884F'],
    ['light','#F3DFC9'],['claro','#F3DFC9'],['natural','#E9CBA3'],['nude','#E6BE98'],
    ['vainilla','#EAD5A8'],['vanilla','#EAD5A8'],['almendra','#A86B43'],['almond','#A86B43'],
    ['sand','#D4AC80'],['arena','#D4AC80'],['honey','#C89A5C'],['miel','#C89A5C'],
    ['cocoa','#6E4A34'],['cacao','#6E4A34'],['capuchino','#7A5238'],['cappuccino','#7A5238'],
    ['golden','#C08A50'],['dorado','#C08A50'],['tan','#C08A50'],
    ['beige','#E3C6A0'],['neutral','#DCC0A0'],['deep','#6E4A34'],['profundo','#6E4A34'],
    ['medium','#C99B6E'],['medio','#C99B6E'],['cafe','#6B4A33'],['chocolate','#4B2E1E'],['capuccino','#7A5238']
  ];
  for(const [k,v] of mapa){ if(n.includes(k)) return v; }
  // Sin palabra clave pero con número (01..10): ubicar en gradiente claro→oscuro
  const m=n.match(/(\d+(?:[.,]\d+)?)/);
  if(m){
    let num=parseFloat(String(m[1]).replace(',','.'));
    if(!isNaN(num)){
      num=Math.max(1,Math.min(10,num));
      const esc=[[1,[243,223,201]],[3,[230,190,152]],[5,[186,128,86]],[7,[140,92,60]],[9,[86,58,42]],[10,[64,44,32]]];
      let a=esc[0],b=esc[esc.length-1];
      for(let i=0;i<esc.length-1;i++){ if(num>=esc[i][0]&&num<=esc[i+1][0]){a=esc[i];b=esc[i+1];break;} }
      const t=(num-a[0])/((b[0]-a[0])||1);
      const rgb=[0,1,2].map(j=>Math.round(a[1][j]+(b[1][j]-a[1][j])*t));
      return '#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
    }
  }
  return null;
}
function getColorHex(n){
  if(!n)return null;
  const norm=s=>s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const key=n.toLowerCase().trim();
  // 1. Coincidencia exacta
  if(colorMap[key])return colorMap[key];
  // 2. Sin acentos
  const nk=norm(n);
  for(const [k,v] of Object.entries(colorMap)){ if(norm(k)===nk)return v; }
  // 3. Quitar números y códigos de tinte (ej "7-77 Rubio Medio" -> "rubio medio")
  const limpio=norm(n).replace(/[0-9\-\.]/g,'').trim();
  if(limpio){
    for(const [k,v] of Object.entries(colorMap)){ if(norm(k)===limpio)return v; }
    // 4. Coincidencia parcial: si el nombre del color aparece en el texto
    for(const [k,v] of Object.entries(colorMap)){ if(limpio.includes(norm(k))&&norm(k).length>3)return v; }
  }
  return null;
}
function selectColor(color,el){
  document.querySelectorAll('#product-detail-modal .color-swatch').forEach(s=>{s.style.border='2px solid transparent';s.style.transform='scale(1)'});
  el.style.border='2px solid #1a1a1a';el.style.transform='scale(1.15)';
  const lb=document.getElementById('sel-color-lb');if(lb)lb.textContent=color;
  window._selectedColor=color;
}
function openProductDetail(id){
  const p=products.find(x=>x.id===id);if(!p)return;
  clearTimeout(window._pdCloseTimer); // cancela el limpiado pendiente si reabres rápido
  window._selectedColor=null;window._pdQty=1;
  window._pdProductId=id;
  window._selectedTamano=(p.tamanos&&p.tamanos.length)?p.tamanos[0]:null;
  const _precioBase=window._selectedTamano?window._selectedTamano.p:p.price;
  const _tamLabel=escHtml(p.tamanoLabel||'Tamaño');
  const _tamanoHtml=(p.tamanos&&p.tamanos.length)?`<div style="margin:12px 0 6px"><div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:6px;font-weight:600">${_tamLabel}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${p.tamanos.map((t,i)=>`<button type="button" onclick="selectTamano(${i})" data-ti="${i}" class="pd-tam-btn" style="padding:8px 14px;border:1.5px solid ${i===0?'var(--primary)':'var(--border)'};background:${i===0?'#fdf0f3':'#fff'};border-radius:20px;cursor:pointer;font-family:var(--sans);font-size:13px;font-weight:600;color:var(--black)">${escHtml(t.t)}</button>`).join('')}</div></div>`:'';
  const galeria=(p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[]);
  const principal=galeria[0]||null;
  const imgHt=principal
    ?`<img id="pd-main-img" ${imgAttrs(principal,1100)} style="width:100%;height:100%;object-fit:contain;object-position:center;display:block" onerror="imgRetry(this)"><span style="display:none;width:100%;height:100%;align-items:center;justify-content:center;font-size:100px">${p.emoji||'✨'}</span>`
    :`<span style="font-size:100px">${p.emoji||'✨'}</span>`;
  // Tira de miniaturas si hay más de una foto
  const thumbsHt=(galeria.length>1)
    ?`<div class="pd-thumbs">${galeria.map((u,i)=>`<img ${imgAttrs(u,160)} onerror="imgFallback(this)" loading="lazy" class="pd-thumb${i===0?' active':''}" onclick="cambiarFotoPrincipal(this,'${u.replace(/'/g,"\\'")}')">`).join('')}</div>`
    :'';
  // Mensaje de WhatsApp: link a MI propia página del producto (nunca el link externo de la foto del proveedor)
  const waMiLink='\n'+getProductUrl(p.id);
  const waTexto='Hola, me interesa este producto de Artemisa Beauty:\n*'+p.name+'* - '+fmt(p.price)+waMiLink;
  const waLink='https://wa.me/573107809662?text='+encodeURIComponent(waTexto);
  // Colores: preferir la lista estructurada (paleta + nombre); si no, el texto antiguo
  let colorPares=[];
  if(Array.isArray(p.coloresLista)&&p.coloresLista.length){
    colorPares=p.coloresLista.filter(c=>c&&c.name).map(c=>({name:c.name,hex:c.hex||getColorHex(c.name)||'#dddddd',stock:c.stock}));
  }else if(p.colors){
    colorPares=p.colors.split(',').map(s=>s.trim()).filter(Boolean).map(nm=>({name:nm,hex:getColorHex(nm)||tonoPielAuto(nm)}));
  }
  let colorHtml='';
  if(colorPares.length){
    const swatches=colorPares.map(c=>{
      const bg=c.hex||'#ddd';
      const inner=(!c.hex)?`<span style="font-size:9px;color:#555;display:flex;align-items:center;justify-content:center;height:100%;padding:2px;text-align:center;line-height:1">${c.name}</span>`:'';
      const agotado=(typeof c.stock==='number' && c.stock<=0);
      const cn=(c.name||'').toLowerCase();
      const dh=(typeof c.hex==='string'&&/^#?[0-9a-fA-F]{3,8}$/.test(c.hex))?c.hex.replace(/"/g,''):'';
      if(agotado){
        return`<div class="color-swatch" data-cn="${cn.replace(/"/g,'')}" data-hex="${dh}" style="width:36px;height:36px;border-radius:6px;border:2px solid transparent;background:${bg};flex-shrink:0;position:relative;opacity:.4;cursor:not-allowed" title="${c.name} (Agotado)">${inner}<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:17px;color:#c0392b;font-weight:800">✕</span></div>`;
      }
      return`<div class="color-swatch" data-cn="${cn.replace(/"/g,'')}" data-hex="${dh}" style="width:36px;height:36px;border-radius:6px;cursor:pointer;border:2px solid transparent;transition:all .2s;background:${bg};flex-shrink:0" title="${c.name}" onclick="selectColor('${c.name.replace(/'/g,"\\'")}',this)">${inner}</div>`;
    }).join('');
    const buscador=colorPares.length>12?`<input type="text" oninput="filtrarColoresPD(this.value)" placeholder="🔍 Buscar color (ej: café, rojo, 7-77)" style="width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:8px;padding:9px 12px;font-size:13px;font-family:var(--sans);margin-bottom:8px;outline:none">`:'';
    colorHtml=`<div style="margin:14px 0 8px"><div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:6px;font-weight:600">Color: <span id="sel-color-lb" style="color:var(--primary)">Selecciona un color</span></div>${buscador}<div id="pd-colores-wrap" class="pd-col-collapse" style="display:flex;gap:8px;flex-wrap:wrap">${swatches}</div><div id="pd-colores-vacio" style="display:none;font-size:12px;color:var(--gray);margin-top:4px">No hay colores con ese nombre.</div><button type="button" id="pd-colores-toggle" onclick="toggleColores()" style="display:none;margin-top:8px;background:none;border:none;color:var(--primary);font-weight:600;font-size:12px;cursor:pointer;font-family:var(--sans);padding:0">Ver más colores ▾</button></div>`;
  }
  g('product-detail-body').innerHTML=`
    <div class="pd-col-img">
      <div class="pd-img" id="pd-img-zoom" style="position:relative;overflow:hidden;cursor:crosshair">${imgHt}${principal?'<div style="position:absolute;bottom:12px;right:12px;background:rgba(0,0,0,.55);color:#fff;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;pointer-events:none;z-index:2">🔍</div>':''}</div>
      ${thumbsHt}
    </div>
    <div class="pd-info">
      <div class="pd-cat">${p.cat}</div>
      <div class="pd-name">${p.name}</div>
      <div class="pd-stars">${p.stars}</div>
      <div class="pd-price">${(!window._selectedTamano&&p.oldPrice)?`<span class="pd-old">${fmt(p.oldPrice)}</span> `:''}<span id="pd-price-val">${fmt(_precioBase)}</span></div>
      ${p.tamano?`<div style="font-size:12px;color:var(--gray);margin:2px 0 6px">Presentación: <strong style="color:var(--black)">${escHtml(p.tamano)}</strong></div>`:''}
      ${_tamanoHtml}
      <div class="addi-lite" id="pd-addi"${_precioBase>=ADDI_MINIMO?'':' style="display:none"'}><span class="addi-ico">A</span><span class="addi-txt">Paga a cuotas con <b>Addi</b></span><button type="button" onclick="mostrarAddi()">Ver cuotas</button></div>
      ${colorHtml}
      <div id="pd-text-wrap" class="pd-collapse">
        <div class="pd-desc">${p.desc||'<em>Sin descripción aún.</em>'}</div>
        ${p.ficha?`<div style="margin-top:14px"><div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:6px;font-weight:600">Ficha técnica</div><ul style="margin:0;padding-left:18px;font-size:13px;color:#444;line-height:1.7">${p.ficha.split(/\n+/).map(l=>l.trim()).filter(Boolean).map(l=>`<li>${escHtml(l)}</li>`).join('')}</ul></div>`:''}
      </div>
      <button id="pd-toggle" onclick="togglePdText()" style="display:none">Mostrar más ▾</button>
      <div style="display:flex;align-items:center;gap:14px;margin:16px 0 4px">
        <span style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);font-weight:600">Cantidad</span>
        <div style="display:inline-flex;align-items:center;border:1px solid var(--border);border-radius:30px;overflow:hidden">
          <button onclick="cambiarPdQty(-1)" style="border:none;background:var(--light);width:38px;height:38px;font-size:20px;cursor:pointer;color:var(--black)">−</button>
          <span id="pd-qty" style="min-width:40px;text-align:center;font-weight:600;font-size:15px">1</span>
          <button onclick="cambiarPdQty(1)" style="border:none;background:var(--light);width:38px;height:38px;font-size:20px;cursor:pointer;color:var(--black)">+</button>
        </div>
      </div>
      <div class="pd-actions">
        <button class="pd-btn-cart cta-guino" onclick="addCartWithColor(${p.id})">🛒 Agregar al carrito</button>
        <a class="pd-btn-wa" href="${waLink}" target="_blank">💬 Pedir por WhatsApp</a>
        <button onclick="compartirProducto(${p.id})" style="width:100%;padding:11px;background:var(--light);color:var(--black);border:1px solid var(--border);cursor:pointer;font-family:var(--sans);font-size:12px;letter-spacing:.06em;text-transform:uppercase;font-weight:500">🔗 Compartir</button>
      </div>
    </div>`;
  g('product-detail-modal').classList.add('open');
  // Colapsar texto largo: mostrar botón solo si el texto es largo
  setTimeout(()=>{
    const tw=g('pd-text-wrap'),tg=g('pd-toggle');
    if(tw&&tg){ if(tw.scrollHeight>tw.clientHeight+12){ tg.style.display='inline-block'; } else { tw.classList.add('open'); tg.style.display='none'; } }
    // Colapsar paleta de colores si ocupa más de ~2 líneas
    const cw=g('pd-colores-wrap'),cg=g('pd-colores-toggle');
    if(cw&&cg){ if(cw.scrollHeight>cw.clientHeight+10){ cg.style.display='inline-block'; } else { cw.classList.add('open'); cg.style.display='none'; } }
  },60);
  activarLente();
}
// ══ ADDI EN LA FICHA (bajo pedido) ══
// Antes se creaba un widget de Addi nuevo cada vez que se abría un producto; al abrir muchos,
// la página se ponía lenta. Ahora el widget (y su script) se cargan SOLO si el cliente toca "Ver cuotas".
const ADDI_MINIMO=50000; // la línea de Addi solo aparece en productos desde este precio
let _addiScript=null;
function cargarScriptAddi(){
  if(window.customElements&&customElements.get('addi-widget')) return Promise.resolve();
  if(_addiScript) return _addiScript;
  _addiScript=new Promise((ok,mal)=>{
    const sc=document.createElement('script'); sc.src='https://s3.amazonaws.com/widgets.addi.com/bundle.min.js'; sc.async=true;
    sc.onload=()=>ok(); sc.onerror=()=>{ _addiScript=null; mal(new Error('addi')); };
    document.head.appendChild(sc);
  });
  return _addiScript;
}
function mostrarAddi(){
  const box=g('pd-addi'); if(!box) return;
  const p=products.find(x=>x.id===window._pdProductId); if(!p) return;
  const precio=window._selectedTamano?window._selectedTamano.p:p.price;
  const btn=box.querySelector('button'); if(btn){ btn.disabled=true; btn.textContent='Cargando…'; }
  cargarScriptAddi().then(()=>{
    const b2=g('pd-addi'); if(!b2) return; // la ficha se cerró mientras cargaba
    b2.className='addi-full';
    b2.innerHTML='<addi-widget price="'+Math.round(Number(precio)||0)+'" ally-slug="artemisabellezajyc-ecommerce"></addi-widget>';
  }).catch(()=>{
    if(btn){ btn.disabled=false; btn.textContent='Ver cuotas'; }
    showToast('No se pudo cargar Addi. Revisa tu conexión.','error');
  });
}
function togglePdText(){
  const tw=g('pd-text-wrap'),tg=g('pd-toggle');if(!tw)return;
  const open=tw.classList.toggle('open');
  if(tg)tg.textContent=open?'Mostrar menos ▴':'Mostrar más ▾';
}
function toggleColores(){
  const cw=g('pd-colores-wrap'),cg=g('pd-colores-toggle');if(!cw)return;
  const open=cw.classList.toggle('open');
  if(cg)cg.textContent=open?'Ver menos colores ▴':'Ver más colores ▾';
}
// Convierte #hex -> {h,s,l} (matiz 0-360, saturación/luz 0-1)
function hexToHsl(hex){
  if(typeof hex!=='string')return null;
  let x=hex.replace('#','').trim();
  if(x.length===3)x=x.split('').map(c=>c+c).join('');
  if(!/^[0-9a-fA-F]{6}/.test(x))return null;
  const r=parseInt(x.slice(0,2),16)/255,gc=parseInt(x.slice(2,4),16)/255,b=parseInt(x.slice(4,6),16)/255;
  const mx=Math.max(r,gc,b),mn=Math.min(r,gc,b),d=mx-mn;
  let h=0;const l=(mx+mn)/2;const s=d===0?0:d/(1-Math.abs(2*l-1));
  if(d!==0){
    if(mx===r)h=((gc-b)/d)%6; else if(mx===gc)h=(b-r)/d+2; else h=(r-gc)/d+4;
    h*=60; if(h<0)h+=360;
  }
  return {h,s,l};
}
// Familias de tono: si el cliente escribe una de estas palabras, se filtra por color real además del nombre
const FAMILIAS_TONO=[
  {keys:['negro','negra'], test:(h,s,l)=>l<=0.17},
  {keys:['blanco','blanca'], test:(h,s,l)=>l>=0.88&&s<0.18},
  {keys:['gris','plata','plateado','plateada','gris claro','gris oscuro'], test:(h,s,l)=>s<0.14&&l>0.17&&l<0.88},
  {keys:['cafe','castano','castaño','marron','marrón','chocolate','moka','mocha','cacao','capuchino','capuccino','tierra','avellana'], test:(h,s,l)=>(h>=8&&h<=45)&&l>=0.1&&l<=0.52&&s>=0.1},
  {keys:['rubio','rubia','dorado','dorada','miel','mostaza','trigo','arena'], test:(h,s,l)=>(h>=33&&h<=62)&&l>=0.42&&s>=0.18},
  {keys:['cobrizo','cobriza','cobre','naranja','durazno','terracota'], test:(h,s,l)=>(h>=10&&h<=36)&&l>0.33&&s>=0.32},
  {keys:['rojo','roja','rojizo','rojiza','vino','cereza','caoba','borgona','borgoña','pelirrojo','carmesi','rubi','frambuesa'], test:(h,s,l)=>((h>=344||h<=13))&&s>=0.22&&l>0.1&&l<0.72},
  {keys:['rosa','rosado','rosada','fucsia','magenta','palo de rosa'], test:(h,s,l)=>((h>300&&h<344))&&s>=0.12&&l>0.16},
  {keys:['morado','morada','violeta','purpura','púrpura','lila','lavanda','uva','ciruela'], test:(h,s,l)=>h>=258&&h<=300&&s>=0.1&&l>0.16},
  {keys:['azul','celeste','turquesa','marino','aguamarina'], test:(h,s,l)=>h>=182&&h<=258&&s>=0.12&&l>0.14},
  {keys:['verde','menta','esmeralda','oliva','jade','pino'], test:(h,s,l)=>h>=74&&h<=176&&s>=0.12&&l>0.18},
  {keys:['amarillo','amarilla'], test:(h,s,l)=>h>=50&&h<=72&&l>0.4&&s>=0.25}
];
// Filtra los swatches de la ficha por NOMBRE y por TONO real del color
function filtrarColoresPD(q){
  const cw=g('pd-colores-wrap');if(!cw)return;
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  const qq=norm(q);
  const cg=g('pd-colores-toggle'),vacio=g('pd-colores-vacio');
  // ¿La búsqueda coincide con una familia de tono? (ej "cafe", "rojo")
  const fams=qq?FAMILIAS_TONO.filter(f=>f.keys.some(k=>norm(k)===qq||(qq.length>=3&&norm(k).includes(qq)))):[];
  let visibles=0;
  cw.querySelectorAll('.color-swatch').forEach(sw=>{
    let match=!qq || norm(sw.getAttribute('data-cn')).includes(qq);
    if(!match && fams.length){
      const hsl=hexToHsl(sw.getAttribute('data-hex')||'');
      if(hsl)match=fams.some(f=>{try{return f.test(hsl.h,hsl.s,hsl.l);}catch(e){return false;}});
    }
    sw.style.display=match?'':'none';
    if(match)visibles++;
  });
  if(qq){ cw.classList.add('open'); if(cg)cg.style.display='none'; }
  if(vacio)vacio.style.display=(qq&&visibles===0)?'block':'none';
}
function cambiarPdQty(delta){
  window._pdQty=Math.max(1,(window._pdQty||1)+delta);
  const el=g('pd-qty');if(el)el.textContent=window._pdQty;
}
function selectTamano(idx){
  const p=products.find(x=>x.id===window._pdProductId);
  if(!p||!p.tamanos||!p.tamanos[idx])return;
  window._selectedTamano=p.tamanos[idx];
  const cont=g('product-detail-body');
  if(cont)cont.querySelectorAll('.pd-tam-btn').forEach(b=>{
    const on=String(b.getAttribute('data-ti'))===String(idx);
    b.style.border='1.5px solid '+(on?'var(--primary)':'var(--border)');
    b.style.background=on?'#fdf0f3':'#fff';
  });
  const pv=g('pd-price-val');if(pv)pv.textContent=fmt(p.tamanos[idx].p);
  const sc=g('siste-cuota');if(sc)sc.textContent='desde '+fmt(Math.round(p.tamanos[idx].p/6));
  actualizarLineaAddi(p.tamanos[idx].p);
}
function actualizarLineaAddi(precio){
  const box=g('pd-addi'); if(!box) return;
  if(box.classList.contains('addi-full')){ // ya mostraba el widget: volver a la línea para que use el precio nuevo
    box.className='addi-lite';
    box.innerHTML='<span class="addi-ico">A</span><span class="addi-txt">Paga a cuotas con <b>Addi</b></span><button type="button" onclick="mostrarAddi()">Ver cuotas</button>';
  }
  box.style.display=(Number(precio)>=ADDI_MINIMO)?'':'none';
}
function addCartWithColor(id){
  const p=products.find(x=>x.id===id);
  if(!p)return;
  if(estaAgotado(p)){showToast('Este producto está agotado','error');return;}
  const cols=(Array.isArray(p.coloresLista)&&p.coloresLista.length)?p.coloresLista.filter(c=>c&&c.name).map(c=>c.name):(p.colors?p.colors.split(',').map(c=>c.trim()).filter(Boolean):[]);
  if(cols.length&&!window._selectedColor){showToast('Selecciona un color primero','error');return}
  const tam=(p.tamanos&&p.tamanos.length)?(window._selectedTamano||p.tamanos[0]):null;
  const precio=tam?tam.p:p.price;
  const qty=Math.max(1,window._pdQty||1);
  const key=String(id)+'_'+(window._selectedColor||'')+'_'+(tam?tam.t:'');
  const ex=cart.find(x=>x._cartKey===key);
  if(ex)ex.qty+=qty;
  else cart.push({...p,price:precio,selectedColor:window._selectedColor||null,selectedTamano:tam?tam.t:null,qty:qty,_cartKey:key});
  updateCartUI();
  showToast('✓ '+qty+' × '+p.name+(tam?' ('+tam.t+')':'')+(window._selectedColor?' - '+window._selectedColor:'')+ ' añadido','success');
  animarAgregado(p);
  closeProductDetail();
}
function closeProductDetail(){
  const m=g('product-detail-modal');if(!m)return;
  m.classList.remove('open');
  window._pdProductId=null;
  // Tras cerrar, vacía el contenido para liberar memoria (foto grande, widget Addi, zoom).
  // Con guardia: si reabres antes de 350ms, no se limpia.
  clearTimeout(window._pdCloseTimer);
  window._pdCloseTimer=setTimeout(()=>{
    if(!m.classList.contains('open')){ const b=g('product-detail-body'); if(b) b.innerHTML=''; }
  },350);
}
function cambiarFotoPrincipal(el,url){
  const main=g('pd-main-img');if(!main)return;
  main.style.transform='scale(1)';main.style.display='block';
  delete main.dataset.fb; delete main.dataset.try;
  main.setAttribute('data-osrc',url); main.src=miniatura(url,1100);
  document.querySelectorAll('.pd-thumb').forEach(t=>t.classList.remove('active'));
  if(el)el.classList.add('active');
}
// Avisa si alguna foto extra del formulario no carga
function chequearFotosExtra(ta){
  const urls=ta.value.split(/[\n|]+/).map(s=>s.trim()).filter(Boolean);
  urls.forEach(u=>{
    if(!/^https?:\/\//.test(u))return;
    const im=new Image();
    im.onerror=()=>showToast('⚠️ Una foto no cargó, revisa el enlace','error');
    im.src=u;
  });
}
function abrirZoom(src){if(!src)return;const ov=g('zoom-overlay');g('zoom-img').src=src;ov.style.display='flex';}
function cerrarZoom(){g('zoom-overlay').style.display='none';}
function activarLente(){
  const cont=g('pd-img-zoom');if(!cont)return;
  const img=cont.querySelector('img');if(!img)return;
  function mover(clientX,clientY){
    const r=cont.getBoundingClientRect();
    const x=Math.max(0,Math.min(100,((clientX-r.left)/r.width)*100));
    const y=Math.max(0,Math.min(100,((clientY-r.top)/r.height)*100));
    img.style.transformOrigin=`${x}% ${y}%`;
    img.style.transform='scale(2.2)';
  }
  function soltar(){img.style.transform='scale(1)';}
  // Mouse (PC)
  cont.addEventListener('mousemove',e=>mover(e.clientX,e.clientY));
  cont.addEventListener('mouseleave',soltar);
  // Táctil (móvil): mantener presionado y arrastrar para hacer zoom
  cont.addEventListener('touchstart',e=>{e.preventDefault();const t=e.touches[0];mover(t.clientX,t.clientY);},{passive:false});
  cont.addEventListener('touchmove',e=>{e.preventDefault();const t=e.touches[0];mover(t.clientX,t.clientY);},{passive:false});
  cont.addEventListener('touchend',soltar);
}


// ══ SEARCH ══
// Normaliza texto: minúsculas, sin tildes/acentos y sin espacios extra
function normTxt(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();}
function openSearch(){g('search-overlay').classList.add('open');g('search-input').focus();g('search-results').innerHTML=''}
function closeSearch(){g('search-overlay').classList.remove('open');g('search-input').value=''}
function doSearch(q){
  const res=g('search-results');
  if(!q.trim()){res.innerHTML='';return}
  // Busca por varias palabras, ignorando tildes y mayúsculas, en nombre, categoría, subcategoría, marca, descripción y ficha técnica
  const terms=normTxt(q).split(' ').filter(Boolean);
  // Coincide aunque sea singular/plural (shampoo ↔ shampoos, crema ↔ cremas)
  const coincide=(hay,t)=>hay.includes(t)||(t.length>3&&t.endsWith('s')&&hay.includes(t.slice(0,-1)))||(t.length>2&&hay.includes(t+'s'));
  const found=products.filter(p=>{
    if(estaOculto(p))return false;
    const hay=normTxt([p.name,p.cat,p.subcat,p.brand,p.desc,p.ficha].filter(Boolean).join(' '));
    return terms.every(t=>coincide(hay,t));
  });
  if(!found.length){res.innerHTML='<div class="sr-empty">No se encontraron productos para "'+escHtml(q)+'"</div>';return}
  res.innerHTML=found.map(p=>`
    <div class="sr-item" onclick="closeSearch();openProductDetail(${p.id})">
      <div class="sr-img">${p.img?`<img ${imgAttrs(p.img,140)} onerror="imgFallback(this)">`:(p.emoji||'✨')}</div>
      <div><div class="sr-name">${p.name}</div><div class="sr-meta">${p.cat} · ${fmt(p.price)}</div></div>
    </div>`).join('');
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSearch();closeProductDetail()}});

// ══ CART ══
function addCart(id){
  const p=products.find(x=>x.id===id);
  if(!p)return;
  if(estaAgotado(p)){showToast('Este producto está agotado','error');return;}
  if(p.tamanos&&p.tamanos.length){openProductDetail(id);return;} // tiene tamaños: que elija uno
  const key=String(id)+'_';
  const ex=cart.find(x=>x._cartKey===key);
  if(ex)ex.qty++;else cart.push({...p,qty:1,_cartKey:key,selectedColor:null});
  updateCartUI();showToast('✓ '+p.name+' añadido','success');
  animarAgregado(p);
}
// ══ ANIMACIÓN AL AGREGAR AL CARRITO ══
// Se recuerda dónde tocó el cliente para que la "bolita" salga desde ahí.
let _ultimoToque=null;
document.addEventListener('pointerdown',e=>{ _ultimoToque={x:e.clientX,y:e.clientY,el:e.target,t:Date.now()}; },{passive:true,capture:true});
function _rebote(el){ if(!el)return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); clearTimeout(el._bumpT); el._bumpT=setTimeout(()=>el.classList.remove('bump'),550); }
function animarAgregado(p){
  try{
    const t=_ultimoToque, fresco=!!(t&&Date.now()-t.t<1500);
    // 1) El botón "+" de la tarjeta se vuelve ✓ un momento (se ve en celular y computador)
    const btn=fresco&&t.el&&t.el.closest?t.el.closest('.card-add'):null;
    if(btn&&!btn._ok){ btn._ok=true; const antes=btn.innerHTML; btn.classList.add('ok'); btn.innerHTML='✓';
      setTimeout(()=>{ btn.classList.remove('ok'); btn.innerHTML=antes; btn._ok=false; },1300); }
    // 2) Una bolita con la foto del producto vuela hasta el carrito
    const destino=[g('cart-float'),document.querySelector('.cart-pill')].find(el=>el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden');
    if(!destino||!Element.prototype.animate) return;
    const r=destino.getBoundingClientRect();
    const x0=fresco?t.x:innerWidth/2, y0=fresco?t.y:innerHeight/2;
    const dx=r.left+r.width/2-x0, dy=r.top+r.height/2-y0;
    const b=document.createElement('div'); b.className='vuela-carrito';
    const src=(p&&typeof p.img==='string'&&/^(https?:|data:)/.test(p.img))?miniatura(p.img,120):'';
    if(src) b.style.backgroundImage='url("'+src.replace(/"/g,'%22')+'")';
    b.style.left=(x0-22)+'px'; b.style.top=(y0-22)+'px';
    document.body.appendChild(b);
    const anim=b.animate([
      {transform:'translate(0,0) scale(.5)',opacity:0},
      {transform:'translate('+(dx*.3)+'px,'+(dy*.3-80)+'px) scale(1.08)',opacity:1,offset:.35},
      {transform:'translate('+dx+'px,'+dy+'px) scale(.35)',opacity:.8}
    ],{duration:760,easing:'cubic-bezier(.45,0,.55,1)'});
    anim.onfinish=anim.oncancel=()=>{ b.remove(); _rebote(destino); _rebote(g('cart-count')); _rebote(g('cart-count-float')); };
    setTimeout(()=>{ if(b.isConnected) b.remove(); },1500);
  }catch(e){}
}
function rmCart(key){cart=cart.filter(x=>(x._cartKey||x.id)!==key);updateCartUI()}
function chQty(key,d){const i=cart.find(x=>(x._cartKey||x.id)===(typeof key==='number'?key:key));if(!i)return;i.qty+=d;if(i.qty<=0)rmCart(key);else updateCartUI()}
function labelItem(i){return (i.name||'')+(i.selectedTamano?' ('+i.selectedTamano+')':'')+(i.selectedColor?' ['+i.selectedColor+']':'');}
function updateCartUI(){
  try{localStorage.setItem('artemisa_cart',JSON.stringify(cart))}catch(e){}
  const total=cart.reduce((s,i)=>s+i.price*i.qty,0),count=cart.reduce((s,i)=>s+i.qty,0);
  g('cart-count').textContent=count;
  // Badge del carrito flotante (se oculta si está vacío)
  const cf=g('cart-count-float');
  if(cf){ cf.textContent=count; cf.style.display=count>0?'flex':'none'; }
  const el=g('cart-items'),ftr=g('cart-ftr');
  if(!cart.length){el.innerHTML='<div class="cart-empty"><span>🛍️</span><p>Tu carrito está vacío</p></div>';ftr.style.display='none';return}
  el.innerHTML=cart.map(i=>`<div class="c-item"><div class="c-img">${i.img?`<img ${imgAttrs(i.img,180)} onerror="imgFallback(this)">`:(i.emoji||'✨')}</div><div class="c-info"><div class="c-name">${i.name}${i.selectedTamano?` <span style="font-size:10px;color:var(--gray)">(${i.selectedTamano})</span>`:''}${i.selectedColor?` <span style="font-size:10px;color:var(--gray)">- ${i.selectedColor}</span>`:''}</div><div class="c-price">${fmt(i.price)}</div><div class="c-qty"><button class="q-btn" onclick="chQty('${i._cartKey||i.id}',-1)">−</button><span class="q-num">${i.qty}</span><button class="q-btn" onclick="chQty('${i._cartKey||i.id}',1)">+</button></div></div><button class="rm-btn" onclick="rmCart('${i._cartKey||i.id}')">×</button></div>`).join('');
  if(g('c-sub'))g('c-sub').textContent=fmt(total);
  if(g('c-sub-cart'))g('c-sub-cart').textContent=fmt(total);
  ftr.style.display='block';
  llenarDeptos();
  calcularEnvio(); // recalcula total con envío si ya eligió depto
}
function toggleCart(){g('cart-sidebar').classList.toggle('open');g('cart-overlay').classList.toggle('open');llenarDeptos();}
function abrirCheckout(){
  if(!cart.length){showToast('El carrito está vacío','error');return}
  // cerrar el carrito lateral y abrir el modal de datos
  g('cart-sidebar').classList.remove('open');
  g('cart-overlay').classList.remove('open');
  g('ck-overlay').classList.add('open');
  document.body.style.overflow='hidden';
  llenarDeptos();calcularEnvio();
}
function cerrarCheckout(){
  g('ck-overlay').classList.remove('open');
  document.body.style.overflow='';
}

// ══ CATALOGO SHEET ══
async function enviarACatalogoSheet(prod){
  try{
    const url=CATALOGO_URL+
      '?accion=addCatalogo'+
      '&id='+encodeURIComponent(prod.id)+
      '&nombre='+encodeURIComponent(prod.name)+
      '&descripcion='+encodeURIComponent(prod.desc||'')+
      '&precio='+encodeURIComponent(prod.price)+
      '&categoria='+encodeURIComponent(prod.cat)+
      '&foto='+encodeURIComponent(prod.img||'')+
      '&badge='+encodeURIComponent(prod.badge||'')+
      '&estrellas='+encodeURIComponent(prod.stars||'★★★★★');
    await new Promise((resolve)=>{
      const img=new Image();
      img.onload=img.onerror=resolve;
      img.src=url;
      setTimeout(resolve,4000);
    });
  }catch(e){console.error('Error Sheet catálogo:',e)}
}

// ══ ENVÍO POR DEPARTAMENTO (costos reales de la tabla VTEX) ══
const COSTOS_ENVIO_DEFAULT={"Bogotá D.C.":9000,"Cundinamarca":13500,"Boyacá":14000,"Caldas":14500,"Antioquia":15000,"Valle del Cauca":15000,"Risaralda":15000,"Quindío":15000,"Tolima":15000,"Huila":15000,"Santander":15000,"Meta":15000,"Casanare":15000,"Cesar":15000,"Córdoba":15000,"Magdalena":15000,"La Guajira":15000,"Caquetá":15000,"Guainía":15000,"Sucre":16000,"Norte de Santander":17000,"Atlántico":18000,"Bolívar":18000,"Cauca":18000,"Nariño":18000,"Chocó":18000,"Guaviare":18000,"Putumayo":19000,"Arauca":20500,"Amazonas":40000,"Vaupés":40000,"Vichada":40000,"San Andrés y Providencia":45000};
const MUNICIPIOS={"Bogotá D.C.":["Bogotá D.C."],"Amazonas":["Leticia","Puerto Nariño"],"Antioquia":["Abejorral","Abriaquí","Alejandría","Amagá","Amalfi","Andes","Angelópolis","Angostura","Anorí","Anzá","Apartadó","Arboletes","Argelia","Armenia","Barbosa","Bello","Belmira","Betania","Betulia","Briceño","Buriticá","Cáceres","Caicedo","Caldas","Campamento","Cañasgordas","Caracolí","Caramanta","Carepa","Carolina del Príncipe","Caucasia","Chigorodó","Cisneros","Ciudad Bolívar","Cocorná","Concepción","Concordia","Copacabana","Dabeiba","Donmatías","Ebéjico","El Bagre","El Carmen de Viboral","El Peñol","El Retiro","El Santuario","Entrerríos","Envigado","Fredonia","Frontino","Giraldo","Girardota","Gómez Plata","Granada","Guadalupe","Guarne","Guatapé","Heliconia","Hispania","Itagüí","Ituango","Jardín","Jericó","La Ceja","La Estrella","La Pintada","La Unión","Liborina","Maceo","Marinilla","Medellín","Montebello","Murindó","Mutatá","Nariño","Nechí","Necoclí","Olaya","Peque","Pueblorrico","Puerto Berrío","Puerto Nare","Puerto Triunfo","Remedios","Rionegro","Sabanalarga","Sabaneta","Salgar","San Andrés de Cuerquia","San Carlos","San Francisco","San Jerónimo","San José de la Montaña","San Juan de Urabá","San Luis","San Pedro de Urabá","San Pedro de los Milagros","San Rafael","San Roque","San Vicente","Santa Bárbara","Santa Fe de Antioquia","Santa Rosa de Osos","Santo Domingo","Segovia","Sonsón","Sopetrán","Támesis","Tarazá","Tarso","Titiribí","Toledo","Turbo","Uramita","Urrao","Valdivia","Valparaíso","Vegachí","Venecia","Vigía del Fuerte","Yalí","Yarumal","Yolombó","Yondó","Zaragoza"],"Arauca":["Arauca","Arauquita","Cravo Norte","Fortul","Puerto Rondón","Saravena","Tame"],"Atlántico":["Baranoa","Barranquilla","Campo de la Cruz","Candelaria","Galapa","Juan de Acosta","Luruaco","Malambo","Manatí","Palmar de Varela","Piojó","Polonuevo","Ponedera","Puerto Colombia","Repelón","Sabanagrande","Sabanalarga","Santa Lucía","Santo Tomás","Soledad","Suán","Tubará","Usiacurí"],"Bolívar":["Achí","Altos del Rosario","Arenal","Arjona","Arroyohondo","Barranco de Loba","Brazuelo de Papayal","Calamar","Cantagallo","Cartagena de Indias","Cicuco","Clemencia","Córdoba","El Carmen de Bolívar","El Guamo","El Peñón","Hatillo de Loba","Magangué","Mahates","Margarita","María la Baja","Mompós","Montecristo","Morales","Norosí","Pinillos","Regidor","Río Viejo","San Cristóbal","San Estanislao","San Fernando","San Jacinto del Cauca","San Jacinto","San Juan Nepomuceno","San Martín de Loba","San Pablo","Santa Catalina","Santa Rosa","Santa Rosa del Sur","Simití","Soplaviento","Talaigua Nuevo","Tiquisio","Turbaco","Turbaná","Villanueva","Zambrano"],"Boyacá":["Almeida","Aquitania","Arcabuco","Belén","Berbeo","Betéitiva","Boavita","Boyacá","Briceño","Buenavista","Busbanzá","Caldas","Campohermoso","Cerinza","Chinavita","Chiquinquirá","Chíquiza","Chiscas","Chita","Chitaraque","Chivatá","Chivor","Ciénega","Cómbita","Coper","Corrales","Covarachía","Cubará","Cucaita","Cuítiva","Duitama","El Cocuy","El Espino","Firavitoba","Floresta","Gachantivá","Gámeza","Garagoa","Guacamayas","Guateque","Guayatá","Güicán","Iza","Jenesano","Jericó","La Capilla","La Uvita","La Victoria","Labranzagrande","Macanal","Maripí","Miraflores","Mongua","Monguí","Moniquirá","Motavita","Muzo","Nobsa","Nuevo Colón","Oicatá","Otanche","Pachavita","Páez","Paipa","Pajarito","Panqueba","Pauna","Paya","Paz del Río","Pesca","Pisba","Puerto Boyacá","Quípama","Ramiriquí","Ráquira","Rondón","Saboyá","Sáchica","Samacá","San Eduardo","San José de Pare","San Luis de Gaceno","San Mateo","San Miguel de Sema","San Pablo de Borbur","Santa María","Santa Rosa de Viterbo","Santa Sofía","Santana","Sativanorte","Sativasur","Siachoque","Soatá","Socha","Socotá","Sogamoso","Somondoco","Sora","Soracá","Sotaquirá","Susacón","Sutamarchán","Sutatenza","Tasco","Tenza","Tibaná","Tibasosa","Tinjacá","Tipacoque","Toca","Togüí","Tópaga","Tota","Tunja","Tununguá","Turmequé","Tuta","Tutazá","Úmbita","Ventaquemada","Villa de Leyva","Viracachá","Zetaquira"],"Caldas":["Aguadas","Anserma","Aranzazu","Belalcázar","Chinchiná","Filadelfia","La Dorada","La Merced","Manizales","Manzanares","Marmato","Marquetalia","Marulanda","Neira","Norcasia","Pácora","Palestina","Pensilvania","Riosucio","Risaralda","Salamina","Samaná","San José","Supía","Victoria","Villamaría","Viterbo"],"Caquetá":["Albania","Belén de los Andaquíes","Cartagena del Chairá","Curillo","El Doncello","El Paujil","Florencia","La Montañita","Milán","Morelia","Puerto Rico","San José del Fragua","San Vicente del Caguán","Solano","Solita","Valparaíso"],"Casanare":["Aguazul","Chámeza","Hato Corozal","La Salina","Maní","Monterrey","Nunchía","Orocué","Paz de Ariporo","Pore","Recetor","Sabanalarga","Sácama","San Luis de Palenque","Támara","Tauramena","Trinidad","Villanueva","Yopal"],"Cauca":["Almaguer","Argelia","Balboa","Bolívar","Buenos Aires","Cajibío","Caldono","Caloto","Corinto","El Tambo","Florencia","Guachené","Guapí","Inzá","Jambaló","La Sierra","La Vega","López de Micay","Mercaderes","Miranda","Morales","Padilla","Páez","Patía","Piamonte","Piendamó","Popayán","Puerto Tejada","Puracé","Rosas","San Sebastián","Santa Rosa","Santander de Quilichao","Silvia","Sotará","Suárez","Sucre","Timbío","Timbiquí","Toribío","Totoró","Villa Rica"],"Cesar":["Aguachica","Agustín Codazzi","Astrea","Becerril","Bosconia","Chimichagua","Chiriguaná","Curumaní","El Copey","El Paso","Gamarra","González","La Gloria (Cesar)","La Jagua de Ibirico","La Paz","Manaure Balcón del Cesar","Pailitas","Pelaya","Pueblo Bello","Río de Oro","San Alberto","San Diego","San Martín","Tamalameque","Valledupar"],"Chocó":["Acandí","Alto Baudó","Bagadó","Bahía Solano","Bajo Baudó","Bojayá","Cantón de San Pablo","Cértegui","Condoto","El Atrato","El Carmen de Atrato","El Carmen del Darién","Istmina","Juradó","Litoral de San Juan","Lloró","Medio Atrato","Medio Baudó","Medio San Juan","Nóvita","Nuquí","Quibdó","Río Iró","Río Quito","Riosucio","San José del Palmar","Sipí","Tadó","Unión Panamericana","Unguía"],"Cundinamarca":["Agua de Dios","Albán","Anapoima","Anolaima","Apulo","Arbeláez","Beltrán","Bituima","Bogotá","Bojacá","Cabrera","Cachipay","Cajicá","Caparrapí","Cáqueza","Carmen de Carupa","Chaguaní","Chía","Chipaque","Choachí","Chocontá","Cogua","Cota","Cucunubá","El Colegio","El Peñón","El Rosal","Facatativá","Fómeque","Fosca","Funza","Fúquene","Fusagasugá","Gachalá","Gachancipá","Gachetá","Gama","Girardot","Granada","Guachetá","Guaduas","Guasca","Guataquí","Guatavita","Guayabal de Síquima","Guayabetal","Gutiérrez","Jerusalén","Junín","La Calera","La Mesa","La Palma","La Peña","La Vega","Lenguazaque","Machetá","Madrid","Manta","Medina","Mosquera","Nariño","Nemocón","Nilo","Nimaima","Nocaima","Pacho","Paime","Pandi","Paratebueno","Pasca","Puerto Salgar","Pulí","Quebradanegra","Quetame","Quipile","Ricaurte","San Antonio del Tequendama","San Bernardo","San Cayetano","San Francisco","San Juan de Rioseco","Sasaima","Sesquilé","Sibaté","Silvania","Simijaca","Soacha","Sopó","Subachoque","Suesca","Supatá","Susa","Sutatausa","Tabio","Tausa","Tena","Tenjo","Tibacuy","Tibirita","Tocaima","Tocancipá","Topaipí","Ubalá","Ubaque","Ubaté","Une","Útica","Venecia","Vergara","Vianí","Villagómez","Villapinzón","Villeta","Viotá","Yacopí","Zipacón","Zipaquirá"],"Córdoba":["Ayapel","Buenavista","Canalete","Cereté","Chimá","Chinú","Ciénaga de Oro","Cotorra","La Apartada","Lorica","Los Córdobas","Momil","Montelíbano","Montería","Moñitos","Planeta Rica","Pueblo Nuevo","Puerto Escondido","Puerto Libertador","Purísima","Sahagún","San Andrés de Sotavento","San Antero","San Bernardo del Viento","San Carlos","San José de Uré","San Pelayo","Tierralta","Tuchín","Valencia"],"Guainía":["Inírida"],"Guaviare":["Calamar","El Retorno","Miraflores","San José del Guaviare"],"Huila":["Acevedo","Agrado","Aipe","Algeciras","Altamira","Baraya","Campoalegre","Colombia","El Pital","Elías","Garzón","Gigante","Guadalupe","Hobo","Íquira","Isnos","La Argentina","La Plata","Nátaga","Neiva","Oporapa","Paicol","Palermo","Palestina","Pitalito","Rivera","Saladoblanco","San Agustín","Santa María","Suaza","Tarqui","Tello","Teruel","Tesalia","Timaná","Villavieja","Yaguará"],"La Guajira":["Albania","Barrancas","Dibulla","Distracción","El Molino","Fonseca","Hatonuevo","La Jagua del Pilar","Maicao","Manaure","Riohacha","San Juan del Cesar","Uribia","Urumita","Villanueva"],"Magdalena":["Algarrobo","Aracataca","Ariguaní","Cerro de San Antonio","Chibolo","Chibolo","Ciénaga","Concordia","El Banco","El Piñón","El Retén","Fundación","Guamal","Nueva Granada","Pedraza","Pijiño del Carmen","Pivijay","Plato","Pueblo Viejo","Remolino","Sabanas de San Ángel","Salamina","San Sebastián de Buenavista","San Zenón","Santa Ana","Santa Bárbara de Pinto","Santa Marta","Sitionuevo","Tenerife","Zapayán","Zona Bananera"],"Meta":["Acacías","Barranca de Upía","Cabuyaro","Castilla la Nueva","Cubarral","Cumaral","El Calvario","El Castillo","El Dorado","Fuente de Oro","Granada","Guamal","La Macarena","La Uribe","Lejanías","Mapiripán","Mesetas","Puerto Concordia","Puerto Gaitán","Puerto Lleras","Puerto López","Puerto Rico","Restrepo","San Carlos de Guaroa","San Juan de Arama","San Juanito","San Martín","Villavicencio","Vista Hermosa"],"Nariño":["Aldana","Ancuyá","Arboleda","Barbacoas","Belén","Buesaco","Chachagüí","Colón","Consacá","Contadero","Córdoba","Cuaspud","Cumbal","Cumbitara","El Charco","El Peñol","El Rosario","El Tablón","El Tambo","Francisco Pizarro","Funes","Guachucal","Guaitarilla","Gualmatán","Iles","Imués","Ipiales","La Cruz","La Florida","La Llanada","La Tola","La Unión","Leiva","Linares","Los Andes","Magüí Payán","Mallama","Mosquera","Nariño","Olaya Herrera","Ospina","Pasto","Policarpa","Potosí","Providencia","Puerres","Pupiales","Ricaurte","Roberto Payán","Samaniego","San Bernardo","San José de Albán","San Lorenzo","San Pablo","San Pedro de Cartago","Sandoná","Santa Bárbara","Santacruz","Sapuyes","Taminango","Tangua","Tumaco","Túquerres","Yacuanquer"],"Norte de Santander":["Ábrego","Arboledas","Bochalema","Bucarasica","Cáchira","Cácota","Chinácota","Chitagá","Convención","Cúcuta","Cucutilla","Duranía","El Carmen","El Tarra","El Zulia","Gramalote","Hacarí","Herrán","La Esperanza","La Playa de Belén","Labateca","Los Patios","Lourdes","Mutiscua","Ocaña","Pamplona","Pamplonita","Puerto Santander","Ragonvalia","Salazar de Las Palmas","San Calixto","San Cayetano","Santiago","Santo Domingo de Silos","Sardinata","Teorama","Tibú","Toledo","Villa Caro","Villa del Rosario"],"Putumayo":["Colón","Mocoa","Orito","Puerto Asís","Puerto Caicedo","Puerto Guzmán","Puerto Leguízamo","San Francisco","San Miguel","Santiago","Sibundoy","Valle del Guamuez","Villagarzón"],"Quindío":["Armenia","Buenavista","Calarcá","Circasia","Córdoba","Filandia","Génova","La Tebaida","Montenegro","Pijao","Quimbaya","Salento"],"Risaralda":["Apía","Balboa","Belén de Umbría","Dosquebradas","Guática","La Celia","La Virginia","Marsella","Mistrató","Pereira","Pueblo Rico","Quinchía","Santa Rosa de Cabal","Santuario"],"San Andrés y Providencia":["Providencia y Santa Catalina Islas","San Andrés"],"Santander":["Aguada","Albania","Aratoca","Barbosa","Barichara","Barrancabermeja","Betulia","Bolívar","Bucaramanga","Cabrera","California","Capitanejo","Carcasí","Cepitá","Cerrito","Charalá","Charta","Chima","Chipatá","Cimitarra","Concepción","Confines","Contratación","Coromoro","Curití","El Carmen de Chucurí","El Guacamayo","El Peñón","El Playón","El Socorro","Encino","Enciso","Florián","Floridablanca","Galán","Gámbita","Girón","Guaca","Guadalupe","Guapotá","Guavatá","Güepsa","Hato","Jesús María","Jordán","La Belleza","La Paz","Landázuri","Lebrija","Los Santos","Macaravita","Málaga","Matanza","Mogotes","Molagavita","Ocamonte","Oiba","Onzaga","Palmar","Palmas del Socorro","Páramo","Piedecuesta","Pinchote","Puente Nacional","Puerto Parra","Puerto Wilches","Rionegro","Sabana de Torres","San Andrés","San Benito","San Gil","San Joaquín","San José de Miranda","San Miguel","San Vicente de Chucurí","Santa Bárbara","Santa Helena del Opón","Simacota","Suaita","Sucre","Suratá","Tona","Valle de San José","Vélez","Vetas","Villanueva","Zapatoca"],"Sucre":["Buenavista","Caimito","Chalán","Colosó","Corozal","Coveñas","El Roble","Galeras","Guaranda","La Unión","Los Palmitos","Majagual","Morroa","Ovejas","Sampués","San Antonio de Palmito","San Benito Abad","San Juan de Betulia","San Marcos","San Onofre","San Pedro","Sincé","Sincelejo","Sucre","Tolú","Tolú Viejo"],"Tolima":["Alpujarra","Alvarado","Ambalema","Anzoátegui","Armero","Ataco","Cajamarca","Carmen de Apicalá","Casabianca","Chaparral","Coello","Coyaima","Cunday","Dolores","El Espinal","Falán","Flandes","Fresno","Guamo","Herveo","Honda","Ibagué","Icononzo","Lérida","Líbano","Mariquita","Melgar","Murillo","Natagaima","Ortega","Palocabildo","Piedras","Planadas","Prado","Purificación","Rioblanco","Roncesvalles","Rovira","Saldaña","San Antonio","San Luis","Santa Isabel","Suárez","Valle de San Juan","Venadillo","Villahermosa","Villarrica"],"Valle del Cauca":["Alcalá","Andalucía","Ansermanuevo","Argelia","Bolívar","Buenaventura","Buga","Bugalagrande","Caicedonia","Cali","Calima","Candelaria","Cartago","Dagua","El Águila","El Cairo","El Cerrito","El Dovio","Florida","Ginebra","Guacarí","Jamundí","La Cumbre","La Unión","La Victoria","Obando","Palmira","Pradera","Restrepo","Riofrío","Roldanillo","San Pedro","Sevilla","Toro","Trujillo","Tuluá","Ulloa","Versalles","Vijes","Yotoco","Yumbo","Zarzal"],"Vaupés":["Carurú","Mitú","Taraira"],"Vichada":["Cumaribo","La Primavera","Puerto Carreño","Santa Rosalía"]};
let COSTOS_ENVIO=Object.assign({},COSTOS_ENVIO_DEFAULT);
let ENVIO_GRATIS_DESDE=160000; // tope para envío gratis
let costoEnvioActual=0;

// ══ CUPONES / DESCUENTOS ══
let cuponesCache=[]; let cuponActual=null; let descuentoActual=0;
function descuentoDeCupon(c,subtotal){
  if(!c)return 0;
  if(c.tipo==='porcentaje') return Math.min(subtotal, Math.round(subtotal*(Number(c.valor)||0)/100));
  return Math.min(subtotal, Math.round(Number(c.valor)||0));
}
function cuponSigueValido(c,subtotal){
  if(!c||!c.activo)return false;
  if(c.minimo && subtotal < Number(c.minimo)) return false;
  if(c.vence){ const v=new Date(c.vence+'T23:59:59'); if(!isNaN(v.getTime()) && v.getTime() < Date.now()) return false; }
  return true;
}
function descuentoVigente(subtotal){ return (cuponActual && cuponSigueValido(cuponActual,subtotal)) ? descuentoDeCupon(cuponActual,subtotal) : 0; }
// La lista de cupones es PRIVADA (solo el admin la lee). La tienda pregunta al servidor por un código a la vez.
let _cuponesOk=false;
async function cargarCuponesFirebase(){
  if(!g('cupones-lista')) return; // en la tienda no se descarga la lista
  try{ const d=await fdb.collection('config').doc('cupones').get(); cuponesCache=(d.exists && Array.isArray(d.data().lista))?d.data().lista:[]; _cuponesOk=true; }
  catch(e){ cuponesCache=[]; _cuponesOk=false; }
  if(typeof renderCuponesPanel==='function') renderCuponesPanel();
}
async function aplicarCupon(){
  const inp=g('co-cupon'); const msg=g('cupon-msg'); if(!inp)return;
  const code=(inp.value||'').trim().toUpperCase();
  const subtotal=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const mostrar=(t,ok)=>{ if(msg){msg.style.display='block';msg.textContent=t;msg.style.color=ok?'#25a244':'#c0392b';} };
  if(!code){ cuponActual=null; if(msg)msg.style.display='none'; calcularEnvio(); return; }
  mostrar('Revisando cupón…',true); if(msg) msg.style.color='var(--gray)';
  let c=null;
  try{
    const r=await fetch('/api/p?cupon='+encodeURIComponent(code),{cache:'no-store'});
    const d=await r.json().catch(()=>({}));
    if(!d.ok){ cuponActual=null; mostrar(d.mensaje||'Ese cupón no existe.',false); calcularEnvio(); return; }
    c=d.cupon;
  }catch(e){ cuponActual=null; mostrar('No pudimos revisar el cupón. Revisa tu conexión e intenta de nuevo.',false); calcularEnvio(); return; }
  if(c.vence){ const v=new Date(c.vence+'T23:59:59'); if(!isNaN(v.getTime()) && v.getTime()<Date.now()){ cuponActual=null; mostrar('Ese cupón ya venció.',false); calcularEnvio(); return; } }
  if(c.minimo && subtotal<Number(c.minimo)){ cuponActual=null; mostrar('Este cupón aplica en compras desde '+fmt(Number(c.minimo))+'.',false); calcularEnvio(); return; }
  cuponActual=c; mostrar('¡Cupón aplicado! 🎉',true); calcularEnvio();
}
function quitarCupon(){ cuponActual=null; descuentoActual=0; const inp=g('co-cupon'); if(inp)inp.value=''; const msg=g('cupon-msg'); if(msg)msg.style.display='none'; calcularEnvio(); }
// Datos mínimos para que el SERVIDOR recalcule el total con precios reales (anti-manipulación)
function payloadVerif(depto){
  return { items: cart.map(i=>({id:i.id, qty:i.qty, tamano:i.selectedTamano||null})), cupon: cuponActual?cuponActual.codigo:'', depto: depto||'' };
}

function llenarDeptos(){
  const dl=g('deptos-list');if(!dl)return;
  dl.innerHTML=Object.keys(COSTOS_ENVIO).map(d=>`<option value="${d}"></option>`).join('');
}
// Llena el desplegable de municipios según el departamento elegido
function llenarCiudades(){
  const dl=g('ciudades-list');if(!dl)return;
  const depto=buscarDepto(g('co-depto')?g('co-depto').value:'');
  const lista=(depto&&MUNICIPIOS[depto])?MUNICIPIOS[depto]:[];
  dl.innerHTML=lista.map(c=>`<option value="${c}"></option>`).join('');
}

// Busca el departamento que coincide con lo que escribió el cliente
function buscarDepto(texto){
  if(!texto)return null;
  const t=texto.toLowerCase().trim();
  // Coincidencia exacta primero
  for(const d in COSTOS_ENVIO){ if(d.toLowerCase()===t)return d; }
  // Coincidencia parcial (escribió una parte)
  for(const d in COSTOS_ENVIO){ if(d.toLowerCase().includes(t))return d; }
  return null;
}

function calcularEnvio(){
  const subtotal=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const box=g('envio-box');
  const textoDepto=g('co-depto').value;
  const depto=buscarDepto(textoDepto);
  // Descuento del cupón (revalida con el subtotal actual)
  if(cuponActual && !cuponSigueValido(cuponActual, subtotal)) cuponActual=null;
  descuentoActual = cuponActual ? descuentoDeCupon(cuponActual, subtotal) : 0;
  const dr=g('c-descuento-row');
  if(dr){
    if(descuentoActual>0){ dr.style.display='flex'; const lbl=g('c-descuento-lbl'); if(lbl)lbl.textContent='Descuento ('+cuponActual.codigo+')'; const dv=g('c-descuento'); if(dv)dv.textContent='- '+fmt(descuentoActual); }
    else dr.style.display='none';
  }
  const base=Math.max(0, subtotal - descuentoActual);
  // ¿Envío gratis por monto?
  if(ENVIO_GRATIS_DESDE>0 && subtotal>=ENVIO_GRATIS_DESDE){
    costoEnvioActual=0;
    if(box)box.style.display='none';
    g('c-envio').innerHTML='<span style="color:#25a244;font-weight:600">GRATIS 🎉</span>';
    g('c-total').textContent=fmt(base);
    return;
  }
  if(box)box.style.display='block';
  costoEnvioActual=depto?COSTOS_ENVIO[depto]:0;
  if(depto){
    g('c-envio').textContent=fmt(costoEnvioActual);
    g('c-total').textContent=fmt(base+costoEnvioActual);
  }else{
    g('c-envio').textContent='Elige tu ciudad';
    g('c-total').textContent=fmt(base);
  }
}

// ══ CHECKOUT ══
// Lee y arma todos los datos del formulario del cliente
function leerDatosCliente(){
  const v=id=>{const e=g(id);return e?e.value.trim():'';};
  const nombreBase=v('co-nombre'), apellido=v('co-apellido');
  const tipodoc=v('co-tipodoc')||'CC', doc=v('co-doc'), notas=v('co-notas');
  const nombre=(nombreBase+' '+apellido).trim();
  const depto=buscarDepto(v('co-depto'))||'';
  const dir=v('co-dir'), ciudad=v('co-ciudad');
  const dirCompleta=[dir, ciudad, depto].filter(Boolean).join(', ')+(notas?(' | Nota: '+notas):'');
  return {nombreBase,apellido,nombre,tipodoc,doc,tel:v('co-tel'),email:(v('co-email')||'').trim().toLowerCase(),dir,ciudad,depto,notas,dirCompleta,docFmt:tipodoc+' '+doc};
}
// Valida que el cliente aceptó términos y condiciones
function terminosOk(){
  const c=g('co-terminos');
  if(!c||!c.checked){showToast('Debes aceptar los términos y condiciones','error');return false}
  return true;
}
async function pagarConMercadoPago(){
  if(!cart.length){showToast('El carrito está vacío','error');return}
  if(!terminosOk())return;
  const d=leerDatosCliente();
  const {nombre,tel,email,dir,depto,ciudad}=d;
  // Validar datos para el envío (obligatorios)
  if(!d.nombreBase||!d.apellido||!d.doc){showToast('Completa nombre, apellido y cédula','error');return}
  if(!tel||!dir||!ciudad){showToast('Completa teléfono, ciudad y dirección','error');return}
  const _subt=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const _gratis=(ENVIO_GRATIS_DESDE>0 && _subt>=ENVIO_GRATIS_DESDE);
  if(!depto && !_gratis){showToast('Elige tu departamento para calcular el envío','error');return}
  if(!email||email.indexOf('@')<0){showToast('Ingresa un correo válido para la confirmación','error');return}
  const btns=document.querySelectorAll('.ck-pagos .checkout-btn');
  btns.forEach(b=>b.disabled=true);
  const btnMP=document.querySelector('.ck-btn-mp');
  btnMP.classList.add('loading');
  try{
    const _desc=descuentoVigente(_subt);
    const items = _desc>0
      ? [{title:'Productos Artemisa Beauty'+(cuponActual?' ('+cuponActual.codigo+')':''),quantity:1,unit_price:Math.max(0,_subt-_desc)}]
      : cart.map(i=>({title:labelItem(i),quantity:i.qty,unit_price:i.price}));
    // Agregar el envío como un item más
    if(costoEnvioActual>0){
      items.push({title:'Envío ('+depto+')',quantity:1,unit_price:costoEnvioActual});
    }
    const orderId='AB-'+Date.now();
    const res=await fetch('/api/crear-pago',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({items,comprador:{nombre,email,telefono:tel},orderId,verif:payloadVerif(depto)})
    });
    const data=await res.json();
    const url=data.init_point||data.sandbox_init_point;
    if(url){
      // Guardar el pedido y notificar antes de redirigir
      try{
        const productos=cart.map(i=>`${labelItem(i)} x${i.qty} (${fmt(i.price*i.qty)})`).join(' | ');
        const total=Math.max(0,_subt-_desc)+costoEnvioActual;
        const dirCompleta=d.dirCompleta;
        const ref=await fdb.collection('pedidos').add({nombre,documento:d.docFmt,telefono:tel,email,direccion:dirCompleta,productos,items:itemsPedido(),cupon:_desc>0?cuponActual.codigo:'',descuento:_desc>0?fmt(_desc):'',envio:fmt(costoEnvioActual),total:fmt(total),fecha:new Date().toISOString(),estado:'⏳ Pago sin confirmar',metodoPago:'Mercado Pago',orderId});
        avisarPedidoNuevo(ref.id);
        // Guardar el ID del pedido para marcarlo PAGADO cuando vuelva aprobado
        try{ localStorage.setItem('ab_pedido_pendiente',ref.id); }catch(e){}
        // Guardar correo en suscriptores
        try{ await fdb.collection('suscriptores').add({email,nombre,origen:'pedido',fecha:new Date().toISOString()}); }catch(e){}
        // Notificar por correo a ti y al cliente (await para que salga ANTES de redirigir a la pasarela)
        await enviarCorreoPedidoNuevo({nombre,telefono:tel,email,direccion:dirCompleta,productos,total:fmt(total)});
        // El correo de confirmación al cliente se envía cuando aceptas el pedido en el panel
        await descontarStock(ref.id);
      }catch(e){}
      window.location.href=url; // Redirige a Mercado Pago
    }else{
      showToast('No se pudo iniciar el pago. Intenta de nuevo.','error');
      btnMP.classList.remove('loading');btns.forEach(b=>b.disabled=false);
    }
  }catch(e){
    showToast('Error al conectar con el pago','error');
    btnMP.classList.remove('loading');btns.forEach(b=>b.disabled=false);
  }
}

// Descuenta las unidades vendidas del inventario y marca agotado al llegar a 0
// Baja el stock a partir de un PEDIDO REAL (pasa el id del documento del pedido).
async function descontarStock(pedidoId){
  // 1) Optimista local (la tienda refleja al instante en este navegador)
  cart.forEach(i=>{
    const p=products.find(x=>String(x.id)===String(i.id));
    if(!p)return;
    if(i.selectedColor && Array.isArray(p.coloresLista)){
      const c=p.coloresLista.find(x=>x && x.name===i.selectedColor);
      if(c && typeof c.stock==='number') c.stock=Math.max(0,c.stock-i.qty);
    }
    if(typeof p.cantidad==='number') p.cantidad=Math.max(0,p.cantidad-i.qty);
  });
  // 2) Autoritativo en el servidor: solo baja el stock de ESE pedido, y una sola vez
  if(pedidoId){
    try{
      await fetch('/api/descontar-stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pedidoId})});
    }catch(e){}
  }
  try{ limpiarCacheProductos(); }catch(e){}
}
// Aviso a tu Telegram de un pedido nuevo (el servidor revisa que el pedido exista y sea reciente)
function avisarPedidoNuevo(pedidoId){
  if(!pedidoId) return;
  try{ fetch('/api/descontar-stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pedidoId,soloAviso:true}),keepalive:true}).catch(()=>{}); }catch(e){}
}
// Lista de items estructurada para guardar en el pedido (la usa el servidor para el stock)
function itemsPedido(){ return cart.map(i=>({id:i.id,qty:i.qty,color:i.selectedColor||null})); }
async function finalizarCompra(){
  if(!terminosOk())return;
  const d=leerDatosCliente();
  const {nombre,tel,email,dir,depto,ciudad}=d;
  if(!d.nombreBase||!d.apellido||!d.doc){showToast('Completa nombre, apellido y cédula','error');return}
  if(!tel||!dir||!ciudad){showToast('Completa teléfono, ciudad y dirección','error');return}
  const _subt=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const _gratis=(ENVIO_GRATIS_DESDE>0 && _subt>=ENVIO_GRATIS_DESDE);
  if(!depto && !_gratis){showToast('Elige tu departamento para calcular el envío','error');return}
  if(!cart.length){showToast('El carrito está vacío','error');return}
  const btn=document.querySelector('.ck-btn-contra');
  btn.classList.add('loading');btn.disabled=true;
  const productos=cart.map(i=>`${labelItem(i)} x${i.qty} (${fmt(i.price*i.qty)})`).join(' | ');
  const _desc=descuentoVigente(_subt);
  const total=Math.max(0,_subt-_desc)+costoEnvioActual;
  const dir2=d.dirCompleta+' | Doc: '+d.docFmt+' | Envío: '+fmt(costoEnvioActual)+(_desc>0?' | Cupón: '+cuponActual.codigo+' (-'+fmt(_desc)+')':'');
  const url=`${SHEET_URL}?accion=addPedido&nombre=${encodeURIComponent(nombre)}&telefono=${encodeURIComponent(tel)}&direccion=${encodeURIComponent(dir2)}&productos=${encodeURIComponent(productos)}&total=${encodeURIComponent(fmt(total))}`;
  try{
    try{ await fetch(url,{mode:'no-cors',cache:'no-cache'}); }
    catch(e){
      await new Promise(r=>{const img=new Image();img.onload=img.onerror=r;img.src=url;setTimeout(r,5000);});
    }
    let pedidoRef=null;
    try{ pedidoRef=await fdb.collection('pedidos').add({nombre,documento:d.docFmt,telefono:tel,direccion:dir2,email,productos,items:itemsPedido(),cupon:_desc>0?cuponActual.codigo:'',descuento:_desc>0?fmt(_desc):'',envio:fmt(costoEnvioActual),total:fmt(total),fecha:new Date().toISOString(),estado:'⏳ Pendiente'}); avisarPedidoNuevo(pedidoRef.id); }
    catch(e){ console.error('Error Firebase pedido:',e); }
    // Guardar correo en suscriptores (para promociones futuras)
    if(email){
      try{ await fdb.collection('suscriptores').add({email,nombre,origen:'pedido',fecha:new Date().toISOString()}); }
      catch(e){ console.error('Error suscriptor:',e); }
    }
    // Enviar correos (a ti y al cliente)
    enviarCorreoPedidoNuevo({nombre,telefono:tel,email,direccion:d.dirCompleta,productos,total:fmt(total)});
    // El correo de confirmación al cliente se envía cuando aceptas el pedido en el panel
    await descontarStock(pedidoRef?pedidoRef.id:null);
    cart=[];cuponActual=null;descuentoActual=0;updateCartUI();
    ['co-nombre','co-apellido','co-doc','co-tel','co-dir','co-ciudad','co-notas','co-email','co-cupon'].forEach(id=>{if(g(id))g(id).value='';});
    cerrarCheckout();
    alert('✅ ¡Pedido recibido!\n\nLo estamos revisando y muy pronto te confirmaremos por WhatsApp o correo. ¡Gracias por tu compra! 🌸');
  }catch(e){
    showToast('Error al enviar pedido. Intenta de nuevo.','error');
  }
  btn.classList.remove('loading');btn.disabled=false;
}

// ══ PAGO CON ADDI (cuotas) ══
async function pagarConAddi(){
  if(!cart.length){showToast('El carrito está vacío','error');return}
  if(!terminosOk())return;
  const d=leerDatosCliente();
  const {nombre,tel,email,dir,depto,ciudad}=d;
  if(!d.nombreBase||!d.apellido||!d.doc){showToast('Completa nombre, apellido y cédula','error');return}
  if(!tel||!dir||!ciudad){showToast('Completa teléfono, ciudad y dirección','error');return}
  const _subt=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const _gratis=(ENVIO_GRATIS_DESDE>0 && _subt>=ENVIO_GRATIS_DESDE);
  if(!depto && !_gratis){showToast('Elige tu departamento para calcular el envío','error');return}
  if(!email||email.indexOf('@')<0){showToast('Ingresa un correo válido','error');return}
  const btn=document.querySelector('.ck-btn-addi');
  btn.classList.add('loading');
  const btns=document.querySelectorAll('.ck-pagos .checkout-btn');btns.forEach(b=>b.disabled=true);
  try{
    const _desc=descuentoVigente(_subt);
    const items = _desc>0
      ? [{sku:'pedido',name:'Productos Artemisa Beauty'+(cuponActual?' ('+cuponActual.codigo+')':''),quantity:1,unit_price:Math.max(0,_subt-_desc),pictureUrl:'',category:'Belleza'}]
      : cart.map(i=>({
          sku:String(i.id),
          name:labelItem(i),
          quantity:i.qty,
          unit_price:i.price,
          pictureUrl:(i.img&&i.img.startsWith('http'))?i.img:'',
          category:i.cat||'Belleza'
        }));
    const orderId='AB-'+Date.now();
    const total=Math.max(0,_subt-_desc)+costoEnvioActual;
    // Guardar el pedido como pendiente antes de redirigir
    try{
      const productos=cart.map(i=>`${labelItem(i)} x${i.qty} (${fmt(i.price*i.qty)})`).join(' | ');
      const ref=await fdb.collection('pedidos').add({nombre,documento:d.docFmt,telefono:tel,email,direccion:d.dirCompleta,productos,items:itemsPedido(),cupon:_desc>0?cuponActual.codigo:'',descuento:_desc>0?fmt(_desc):'',envio:fmt(costoEnvioActual),total:fmt(total),fecha:new Date().toISOString(),estado:'⏳ Addi - sin confirmar',metodoPago:'Addi',orderId});
      avisarPedidoNuevo(ref.id);
      try{ localStorage.setItem('ab_pedido_pendiente',ref.id); }catch(e){}
      try{ await fdb.collection('suscriptores').add({email,nombre,origen:'pedido',fecha:new Date().toISOString()}); }catch(e){}
      // await para que el correo salga ANTES de redirigir a Addi
      await enviarCorreoPedidoNuevo({nombre,telefono:tel,email,direccion:d.dirCompleta,productos,total:fmt(total)});
    }catch(e){}
    const res=await fetch('/api/addi-pago',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({items,cliente:{nombre:d.nombreBase,apellido:d.apellido,documento:d.doc,telefono:tel,email,ciudad,direccion:dir},orderId,subtotal:Math.max(0,_subt-_desc),envio:costoEnvioActual,verif:payloadVerif(depto)})
    });
    const data=await res.json();
    if(data.url){
      window.location.href=data.url;
    }else{
      showToast('Addi no está disponible en este momento. Intenta con otro método.','error');
      console.error('Addi:',data);
      btn.classList.remove('loading');btns.forEach(b=>b.disabled=false);
    }
  }catch(e){
    showToast('Error al conectar con Addi','error');
    btn.classList.remove('loading');btns.forEach(b=>b.disabled=false);
  }
}

// ══ PAGO CON SISTECRÉDITO (cuotas) ══
async function pagarConSistecredito(){
  if(!cart.length){showToast('El carrito está vacío','error');return}
  if(!terminosOk())return;
  const d=leerDatosCliente();
  const {nombre,tel,email,dir,depto,ciudad}=d;
  if(!d.nombreBase||!d.apellido||!d.doc){showToast('Completa nombre, apellido y cédula','error');return}
  if(!tel||!dir||!ciudad){showToast('Completa teléfono, ciudad y dirección','error');return}
  const _subt=cart.reduce((s,i)=>s+i.price*i.qty,0);
  const _gratis=(ENVIO_GRATIS_DESDE>0 && _subt>=ENVIO_GRATIS_DESDE);
  if(!depto && !_gratis){showToast('Elige tu departamento para calcular el envío','error');return}
  if(!email||email.indexOf('@')<0){showToast('Ingresa un correo válido','error');return}
  const btn=document.querySelector('.ck-btn-siste');
  if(btn)btn.classList.add('loading');
  const btns=document.querySelectorAll('.ck-pagos .checkout-btn');btns.forEach(b=>b.disabled=true);
  const restaurar=()=>{ if(btn)btn.classList.remove('loading'); btns.forEach(b=>b.disabled=false); };
  try{
    const orderId='AB-'+Date.now();
    const _desc=descuentoVigente(_subt);
    const total=Math.max(0,_subt-_desc)+costoEnvioActual;
    // Guardar el pedido como pendiente antes de redirigir
    try{
      const productos=cart.map(i=>`${labelItem(i)} x${i.qty} (${fmt(i.price*i.qty)})`).join(' | ');
      const ref=await fdb.collection('pedidos').add({nombre,documento:d.docFmt,telefono:tel,email,direccion:d.dirCompleta,productos,items:itemsPedido(),cupon:_desc>0?cuponActual.codigo:'',descuento:_desc>0?fmt(_desc):'',envio:fmt(costoEnvioActual),total:fmt(total),fecha:new Date().toISOString(),estado:'⏳ Sistecrédito - sin confirmar',metodoPago:'Sistecrédito',orderId});
      avisarPedidoNuevo(ref.id);
      try{ localStorage.setItem('ab_pedido_pendiente',ref.id); }catch(e){}
      try{ await fdb.collection('suscriptores').add({email,nombre,origen:'pedido',fecha:new Date().toISOString()}); }catch(e){}
      await enviarCorreoPedidoNuevo({nombre,telefono:tel,email,direccion:d.dirCompleta,productos,total:fmt(total)});
    }catch(e){}
    const res=await fetch('/api/sistecredito?action=pago',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({cliente:{nombre:d.nombreBase,apellido:d.apellido,tipodoc:d.tipodoc,documento:d.doc,telefono:tel,email,ciudad,direccion:dir},orderId,total,verif:payloadVerif(depto)})
    });
    const data=await res.json();
    if(data.url){ window.location.href=data.url; return; }
    if(!data.transactionId){
      showToast('Sistecrédito no está disponible en este momento. Intenta con otro método.','error');
      console.error('Sistecrédito:',data); restaurar(); return;
    }
    // El link aún no está listo: consultamos el estado unos segundos
    // (el botón sigue mostrando "Procesando…")
    const idTx=data.transactionId;
    for(let i=0;i<14;i++){
      await new Promise(r=>setTimeout(r,1500));
      try{
        const r2=await fetch('/api/sistecredito?action=estado&id='+encodeURIComponent(idTx));
        const e2=await r2.json();
        if(e2.url){ window.location.href=e2.url; return; }
        if(['Rejected','Cancelled','Expired','Abandoned','Failed'].includes(e2.estado)){
          showToast('No se pudo iniciar el crédito con Sistecrédito. Intenta con otro método.','error'); restaurar(); return;
        }
      }catch(e){}
    }
    showToast('Sistecrédito está tardando en responder. Intenta de nuevo o usa otro método.','error'); restaurar();
  }catch(e){
    showToast('Error al conectar con Sistecrédito','error'); restaurar();
  }
}

// ══ GENERADOR DE PUBLICACIONES REDES ══
// ══ GENERADOR DE IMÁGENES PARA REDES ══
function llenarSelectImagenes(){
  const sel=g('img-producto');if(!sel)return;
  if(!products.length){sel.innerHTML='<option value="">No hay productos</option>';return}
  sel.innerHTML=products.map(p=>`<option value="${p.id}">${p.name}</option>`).join('');
}

let slideActual=0;
const SLIDES_CARRUSEL=['portada','beneficio','beneficios2','como_usar','compra'];

function onCambioEstilo(){
  const estilo=g('img-estilo').value;
  const label=g('img-texto-label');
  const input=g('img-texto-extra');
  const navCarrusel=g('img-carrusel-nav');
  const btnUno=g('btn-descargar-img');
  const btnCarrusel=g('btn-descargar-carrusel');

  if(estilo==='carrusel'){
    navCarrusel.style.display='flex';
    btnUno.style.display='none';
    btnCarrusel.style.display='block';
    slideActual=0;
    actualizarLabelSlide();
  }else{
    navCarrusel.style.display='none';
    btnUno.style.display='block';
    btnCarrusel.style.display='none';
  }

  if(estilo==='dato'){label.textContent='Dato de belleza';input.placeholder='Ej: Estimula el crecimiento del cabello';}
  else if(estilo==='oferta'){label.textContent='Texto de la oferta';input.placeholder='Ej: 20% OFF esta semana';}
  else if(estilo==='carrusel'){label.textContent='Beneficio principal (opcional)';input.placeholder='Ej: Cabello más fuerte en 30 días';}
  else if(estilo==='premium'){label.textContent='Ingredientes destacados (separa con coma)';input.placeholder='Ej: Cebolla Roja, Niacinamida, Aminoácidos';}
  else{label.textContent='Texto extra (opcional)';input.placeholder='Ej: Envío gratis';}
  dibujarImagenPost();
}

function cambiarSlide(dir){
  slideActual+=dir;
  if(slideActual<0)slideActual=4;
  if(slideActual>4)slideActual=0;
  actualizarLabelSlide();
  dibujarImagenPost();
}
function actualizarLabelSlide(){
  const lbl=g('img-slide-label');
  if(lbl)lbl.textContent='Slide '+(slideActual+1)+' de 5';
}

function cargarImagenProm(src){
  return new Promise(resolve=>{
    if(!src){resolve(null);return;}
    const img=new Image();
    img.crossOrigin='anonymous';
    img.onload=()=>resolve(img);
    img.onerror=()=>resolve(null);
    img.src=src;
  });
}

// Envuelve texto en varias líneas según ancho
function envolverTexto(ctx,texto,maxWidth){
  const palabras=texto.split(' ');
  const lineas=[];let linea='';
  for(const pal of palabras){
    const prueba=linea?linea+' '+pal:pal;
    if(ctx.measureText(prueba).width>maxWidth&&linea){lineas.push(linea);linea=pal;}
    else linea=prueba;
  }
  if(linea)lineas.push(linea);
  return lineas;
}

async function dibujarImagenPost(){
  const canvas=g('img-canvas');if(!canvas)return;
  const pid=parseInt(g('img-producto').value);
  const p=products.find(x=>x.id===pid);
  if(!p)return;
  const formato=g('img-formato').value;
  const estilo=g('img-estilo').value;
  const extra=g('img-texto-extra').value.trim();

  // Si es carrusel, usar la función especial
  if(estilo==='carrusel'){ await dibujarSlideCarrusel(canvas,p,formato,extra,slideActual); return; }
  // Si es premium, usar la función premium
  if(estilo==='premium'){ await dibujarPremium(canvas,p,formato,extra); return; }

  // Dimensiones
  const W=1080, H=formato==='feed'?1080:1920;
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');

  // Colores Artemisa
  const ROSA='#b5516a', ROSA_CLARO='#f9eef1', DORADO='#c9a96e', OSCURO='#2d2d2d';

  // Fondo degradado
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,'#ffffff');
  grad.addColorStop(1,ROSA_CLARO);
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);

  // Borde decorativo
  ctx.strokeStyle=ROSA;ctx.lineWidth=12;
  ctx.strokeRect(24,24,W-48,H-48);

  // Header: logo marca
  ctx.fillStyle=ROSA;ctx.textAlign='center';
  ctx.font='600 40px Georgia, serif';
  ctx.fillText('🌸 ARTEMISA BEAUTY', W/2, 110);
  ctx.strokeStyle=DORADO;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(W/2-160,135);ctx.lineTo(W/2+160,135);ctx.stroke();

  // Imagen del producto
  const img=await cargarImagenProm(p.img);
  const imgY=formato==='feed'?180:260;
  const imgSize=formato==='feed'?520:640;
  const imgX=(W-imgSize)/2;
  // Marco blanco para la foto
  ctx.fillStyle='#fff';
  ctx.fillRect(imgX-10,imgY-10,imgSize+20,imgSize+20);
  ctx.strokeStyle=ROSA_CLARO;ctx.lineWidth=1;
  ctx.strokeRect(imgX-10,imgY-10,imgSize+20,imgSize+20);
  if(img){
    // Dibujar imagen ajustada (contain)
    const escala=Math.min(imgSize/img.width,imgSize/img.height);
    const w=img.width*escala,h=img.height*escala;
    ctx.drawImage(img,imgX+(imgSize-w)/2,imgY+(imgSize-h)/2,w,h);
  }else{
    ctx.fillStyle=ROSA_CLARO;ctx.fillRect(imgX,imgY,imgSize,imgSize);
    ctx.fillStyle=ROSA;ctx.font='120px serif';ctx.fillText(p.emoji||'🌸',W/2,imgY+imgSize/2+40);
  }

  // Nombre del producto
  let y=imgY+imgSize+90;
  ctx.fillStyle=OSCURO;ctx.font='bold 52px Georgia, serif';
  const nombreLineas=envolverTexto(ctx,p.name,W-160);
  nombreLineas.slice(0,2).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=62;});
  y+=10;

  // Contenido según estilo
  if(estilo==='precio'){
    ctx.fillStyle=ROSA;ctx.font='bold 72px Arial, sans-serif';
    ctx.fillText('$'+(p.price||0).toLocaleString('es-CO'),W/2,y);
    y+=90;
    // Botón de compra
    ctx.fillStyle=ROSA;
    const bw=440,bh=80,bx=(W-bw)/2;
    ctx.beginPath();ctx.roundRect(bx,y,bw,bh,40);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 34px Arial, sans-serif';
    ctx.fillText('COMPRA POR WHATSAPP',W/2,y+52);
    y+=bh+20;
  }else if(estilo==='dato'){
    ctx.fillStyle=DORADO;ctx.font='bold 30px Arial';
    ctx.fillText('✨ ¿SABÍAS QUE?',W/2,y);y+=54;
    ctx.fillStyle=OSCURO;ctx.font='36px Arial, sans-serif';
    const dato=extra||(p.desc?p.desc.substring(0,120):'Un producto ideal para tu rutina de belleza');
    envolverTexto(ctx,dato,W-200).slice(0,4).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=48;});
  }else if(estilo==='oferta'){
    // Banda de oferta
    ctx.fillStyle=ROSA;
    ctx.save();ctx.translate(W/2,y);
    const bw=560,bh=100;
    ctx.beginPath();ctx.roundRect(-bw/2,-20,bw,bh,16);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 46px Arial, sans-serif';
    ctx.fillText(extra||'¡OFERTA ESPECIAL!',0,42);
    ctx.restore();
    y+=120;
    ctx.fillStyle=ROSA;ctx.font='bold 64px Arial, sans-serif';
    ctx.fillText('$'+(p.price||0).toLocaleString('es-CO'),W/2,y);y+=80;
  }

  // Footer: WhatsApp
  ctx.fillStyle=OSCURO;ctx.font='28px Arial, sans-serif';
  ctx.fillText('📲 WhatsApp: 310 780 9662',W/2,H-70);
}

async function dibujarPremium(canvas,p,formato,extra){
  const W=1080, H=formato==='feed'?1080:1920;
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const ROSA='#b5516a', DORADO='#c9a96e', OSCURO='#3d3227', BEIGE_T='#8a7860';

  // Fondo elegante beige degradado
  const grad=ctx.createLinearGradient(0,0,W,H);
  grad.addColorStop(0,'#f3ece4');
  grad.addColorStop(1,'#e6dcd0');
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);

  ctx.textAlign='center';

  // Marca arriba (más pequeña y discreta)
  ctx.fillStyle=ROSA;ctx.font='600 26px Georgia, serif';
  ctx.fillText('🌸 ARTEMISA BEAUTY', W/2, 62);

  // Título (nombre del producto)
  ctx.fillStyle=BEIGE_T;ctx.font='600 40px Arial, sans-serif';
  let y=140;
  envolverTexto(ctx,p.name,W-160).slice(0,2).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=48;});

  // Subtítulo desde la descripción
  if(p.desc){
    ctx.fillStyle=OSCURO;ctx.font='26px Arial, sans-serif';
    y+=6;
    envolverTexto(ctx,p.desc.substring(0,90),W-240).slice(0,2).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=34;});
  }

  // Foto del producto (centro) con marco redondeado tipo tarjeta blanca
  const img=await cargarImagenProm(p.img);
  const imgSize=formato==='feed'?440:560;
  const imgX=(W-imgSize)/2;
  const imgY=y+30;
  const pad=24;
  // Tarjeta de fondo blanca redondeada con sombra (para que la foto combine)
  ctx.save();
  ctx.shadowColor='rgba(120,90,60,.25)';ctx.shadowBlur=40;ctx.shadowOffsetY=15;
  ctx.fillStyle='#ffffff';
  ctx.beginPath();ctx.roundRect(imgX-pad,imgY-pad,imgSize+pad*2,imgSize+pad*2,24);ctx.fill();
  ctx.restore();
  if(img){
    const esc=Math.min(imgSize/img.width,imgSize/img.height);
    const w=img.width*esc,h=img.height*esc;
    ctx.drawImage(img,imgX+(imgSize-w)/2,imgY+(imgSize-h)/2,w,h);
  }else{
    ctx.fillStyle=ROSA;ctx.font='140px serif';ctx.fillText(p.emoji||'🌸',W/2,imgY+imgSize/2+50);
  }

  // Sellos de garantía (círculos a los lados de la foto)
  const sellos=['LIBRE DE\nQUÍMICOS','DISMINUYE\nLA CAÍDA','CLÍNICAMENTE\nCOMPROBADO'];
  const iconos=['🌿','💧','⚕️'];
  const selloR=52;
  const ladoX=[imgX-90, imgX-90, imgX+imgSize+90];
  const selloY=[imgY+70, imgY+imgSize-70, imgY+imgSize/2];
  for(let i=0;i<3;i++){
    const sx=ladoX[i], sy=selloY[i];
    ctx.beginPath();ctx.arc(sx,sy,selloR,0,Math.PI*2);
    ctx.fillStyle='#fff';ctx.fill();
    ctx.strokeStyle=DORADO;ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle=BEIGE_T;ctx.font='34px serif';ctx.fillText(iconos[i],sx,sy+2);
    ctx.fillStyle=BEIGE_T;ctx.font='bold 14px Arial';
    const lineas=sellos[i].split('\n');
    lineas.forEach((ln,j)=>ctx.fillText(ln,sx,sy+selloR+20+j*16));
  }

  // Precio en círculo (esquina)
  const pcx=W-130, pcy=imgY+30;
  ctx.beginPath();ctx.arc(pcx,pcy,70,0,Math.PI*2);
  ctx.fillStyle=ROSA;ctx.fill();
  ctx.fillStyle='#fff';ctx.font='bold 34px Arial';
  ctx.fillText('$'+Math.round((p.price||0)/1000)+'mil',pcx,pcy+2);
  ctx.font='16px Arial';ctx.fillText('PRECIO',pcx,pcy-24);

  // Ingredientes destacados abajo (etiquetas)
  const ingredientes = extra
    ? extra.split(',').map(s=>s.trim()).filter(Boolean)
    : ['Fórmula natural','Alta calidad','Resultados reales'];
  let by=formato==='feed'?H-140:H-220;
  ctx.font='bold 26px Arial';
  // Calcular anchos y centrar
  const gap=16;
  let filaAncho=0;
  const anchos=ingredientes.map(ing=>{const w=ctx.measureText(ing).width+48;filaAncho+=w+gap;return w;});
  filaAncho-=gap;
  // Si caben en una fila, centrar; si no, apilar
  if(filaAncho<=W-80){
    let bx=(W-filaAncho)/2;
    ingredientes.forEach((ing,i)=>{
      ctx.fillStyle=BEIGE_T;
      ctx.beginPath();ctx.roundRect(bx,by,anchos[i],48,8);ctx.fill();
      ctx.fillStyle='#fff';ctx.fillText(ing,bx+anchos[i]/2,by+32);
      bx+=anchos[i]+gap;
    });
  }else{
    ingredientes.slice(0,3).forEach((ing,i)=>{
      const w=ctx.measureText(ing).width+48;
      const bx=(W-w)/2;
      ctx.fillStyle=BEIGE_T;
      ctx.beginPath();ctx.roundRect(bx,by,w,48,8);ctx.fill();
      ctx.fillStyle='#fff';ctx.fillText(ing,W/2,by+32);
      by+=58;
    });
  }

  // Footer WhatsApp (banda rosa)
  ctx.fillStyle=ROSA;ctx.fillRect(0,H-70,W,70);
  ctx.fillStyle='#fff';ctx.font='bold 28px Arial';
  ctx.fillText('📲 Pide el tuyo: 310 780 9662',W/2,H-28);
}

async function dibujarSlideCarrusel(canvas,p,formato,extra,slide){
  const W=1080, H=formato==='feed'?1080:1920;
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const ROSA='#b5516a', ROSA_CLARO='#f9eef1', DORADO='#c9a96e', OSCURO='#2d2d2d';

  // Fondo
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,'#ffffff');grad.addColorStop(1,ROSA_CLARO);
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle=ROSA;ctx.lineWidth=12;ctx.strokeRect(24,24,W-48,H-48);

  // Header
  ctx.fillStyle=ROSA;ctx.textAlign='center';
  ctx.font='600 38px Georgia, serif';
  ctx.fillText('🌸 ARTEMISA BEAUTY', W/2, 100);

  // Indicador de slide (puntitos)
  const cx=W/2, cy=H-60;
  for(let i=0;i<5;i++){
    ctx.fillStyle=i===slide?ROSA:'#ddd';
    ctx.beginPath();ctx.arc(cx-80+i*40,cy,8,0,Math.PI*2);ctx.fill();
  }

  const cy2=formato==='feed'?H/2:H/2-100;
  ctx.textAlign='center';

  if(slide===0){
    // PORTADA
    const img=await cargarImagenProm(p.img);
    const imgSize=formato==='feed'?440:560;
    const imgX=(W-imgSize)/2, imgY=180;
    ctx.fillStyle='#fff';ctx.fillRect(imgX-10,imgY-10,imgSize+20,imgSize+20);
    if(img){const esc=Math.min(imgSize/img.width,imgSize/img.height);const w=img.width*esc,h=img.height*esc;ctx.drawImage(img,imgX+(imgSize-w)/2,imgY+(imgSize-h)/2,w,h);}
    else{ctx.fillStyle=ROSA;ctx.font='120px serif';ctx.fillText(p.emoji||'🌸',W/2,imgY+imgSize/2);}
    let y=imgY+imgSize+80;
    ctx.fillStyle=OSCURO;ctx.font='bold 56px Georgia, serif';
    envolverTexto(ctx,p.name,W-160).slice(0,2).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=66;});
    ctx.fillStyle=DORADO;ctx.font='30px Arial';ctx.fillText('Desliza para conocer más →',W/2,y+30);
  }else if(slide===1){
    ctx.font='90px serif';ctx.fillText('✨',W/2,cy2-160);
    ctx.fillStyle=ROSA;ctx.font='bold 44px Arial';ctx.fillText('BENEFICIO PRINCIPAL',W/2,cy2-70);
    ctx.fillStyle=OSCURO;ctx.font='40px Arial';
    const b=extra||(p.desc?p.desc.substring(0,100):'Resultados visibles desde las primeras semanas');
    let y=cy2;envolverTexto(ctx,b,W-220).slice(0,4).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=52;});
  }else if(slide===2){
    ctx.font='90px serif';ctx.fillText('💧',W/2,cy2-160);
    ctx.fillStyle=ROSA;ctx.font='bold 44px Arial';ctx.fillText('¿POR QUÉ ELEGIRLO?',W/2,cy2-70);
    ctx.fillStyle=OSCURO;ctx.font='38px Arial';
    const puntos=['✓ Calidad garantizada','✓ Ideal para tu rutina','✓ Resultados reales'];
    let y=cy2;puntos.forEach(pt=>{ctx.fillText(pt,W/2,y);y+=64;});
  }else if(slide===3){
    ctx.font='90px serif';ctx.fillText('📋',W/2,cy2-160);
    ctx.fillStyle=ROSA;ctx.font='bold 44px Arial';ctx.fillText('CÓMO USARLO',W/2,cy2-70);
    ctx.fillStyle=OSCURO;ctx.font='38px Arial';
    const pasos=['1. Aplica sobre piel/cabello limpio','2. Usa según indicaciones','3. Sé constante para ver resultados'];
    let y=cy2;pasos.forEach(pt=>{envolverTexto(ctx,pt,W-200).forEach(ln=>{ctx.fillText(ln,W/2,y);y+=52;});y+=12;});
  }else if(slide===4){
    const img=await cargarImagenProm(p.img);
    const imgSize=formato==='feed'?300:400;
    const imgX=(W-imgSize)/2, imgY=180;
    ctx.fillStyle='#fff';ctx.fillRect(imgX-10,imgY-10,imgSize+20,imgSize+20);
    if(img){const esc=Math.min(imgSize/img.width,imgSize/img.height);const w=img.width*esc,h=img.height*esc;ctx.drawImage(img,imgX+(imgSize-w)/2,imgY+(imgSize-h)/2,w,h);}
    let y=imgY+imgSize+80;
    ctx.fillStyle=ROSA;ctx.font='bold 80px Arial';ctx.fillText('$'+(p.price||0).toLocaleString('es-CO'),W/2,y);y+=100;
    ctx.fillStyle=ROSA;const bw=480,bh=90,bx=(W-bw)/2;
    ctx.beginPath();ctx.roundRect(bx,y,bw,bh,45);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 36px Arial';ctx.fillText('PIDE POR WHATSAPP',W/2,y+58);
    y+=bh+50;
    ctx.fillStyle=OSCURO;ctx.font='30px Arial';ctx.fillText('📲 310 780 9662',W/2,y);
  }
}

async function descargarCarruselCompleto(){
  const canvas=g('img-canvas');
  const p=products.find(x=>x.id===parseInt(g('img-producto').value));
  const formato=g('img-formato').value;
  const extra=g('img-texto-extra').value.trim();
  if(!p){showToast('Elige un producto','error');return}
  const nombre=p.name.replace(/[^a-z0-9]/gi,'-').toLowerCase();
  showToast('Descargando 5 imágenes...','success');
  for(let i=0;i<5;i++){
    await dibujarSlideCarrusel(canvas,p,formato,extra,i);
    await new Promise(r=>setTimeout(r,300));
    const link=document.createElement('a');
    link.download='artemisa-'+nombre+'-slide'+(i+1)+'.png';
    link.href=canvas.toDataURL('image/png');
    link.click();
    await new Promise(r=>setTimeout(r,400));
  }
  // Volver al slide actual
  dibujarImagenPost();
  showToast('✓ 5 imágenes descargadas','success');
}

async function generarDescripcionRed(){
  const pid=parseInt(g('img-producto').value);
  const p=products.find(x=>x.id===pid);
  if(!p){showToast('Elige un producto','error');return}
  const red=g('img-red-desc').value;
  const btn=g('btn-gen-desc-red');
  btn.disabled=true;btn.textContent='Generando...';

  const redInfo={
    instagram:'Instagram: texto atractivo con emojis, llamado a la acción, y al final 8-12 hashtags de belleza relevantes en español y Colombia',
    tiktok:'TikTok: texto corto, juvenil y con gancho, pocos emojis, 4-6 hashtags virales de belleza',
    facebook:'Facebook: texto conversacional un poco más largo, cálido, con emojis moderados y 3-4 hashtags'
  };
  const prompt=`Eres la community manager de Artemisa Beauty, tienda de belleza colombiana. Crea una descripción para ${redInfo[red]}.

Producto: "${p.name}"
Categoría: ${p.cat}${p.subcat?' - '+p.subcat:''}
Precio: $${(p.price||0).toLocaleString('es-CO')}
${p.desc?'Descripción: '+p.desc:''}
WhatsApp: 3107809662

Escribe SOLO el texto listo para copiar y pegar, sin comillas ni explicaciones. Español colombiano.`;

  try{
    const res=await fetchAdmin('/api/generar-descripcion',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nombre:prompt,categoria:p.cat})
    });
    const data=await res.json();
    const texto=(data.descripcion||'').trim();
    if(!texto)throw new Error();
    g('img-desc-texto').value=texto;
    g('img-desc-resultado').style.display='block';
  }catch(e){showToast('Error al generar. Intenta de nuevo.','error');}
  btn.disabled=false;btn.textContent='✨ Generar descripción';
}

function copiarDescripcionRed(){
  const texto=g('img-desc-texto').value;
  if(!texto)return;
  navigator.clipboard.writeText(texto).then(()=>showToast('✓ Descripción copiada','success'))
  .catch(()=>{g('img-desc-texto').select();document.execCommand('copy');showToast('✓ Copiada','success');});
}

async function descargarImagenPost(){
  await dibujarImagenPost();
  const canvas=g('img-canvas');
  const p=products.find(x=>x.id===parseInt(g('img-producto').value));
  const formato=g('img-formato').value;
  const nombre=(p?p.name.replace(/[^a-z0-9]/gi,'-').toLowerCase():'post')+'-'+formato;
  const link=document.createElement('a');
  link.download='artemisa-'+nombre+'.png';
  link.href=canvas.toDataURL('image/png');
  link.click();
  showToast('✓ Imagen descargada','success');
}

function llenarSelectSocial(){
  const sel=g('social-producto');if(!sel)return;
  if(!products.length){sel.innerHTML='<option value="">No hay productos</option>';return}
  sel.innerHTML=products.map(p=>`<option value="${p.id}">${p.name}</option>`).join('');
}

async function generarPublicacion(){
  const pid=parseInt(g('social-producto').value);
  const p=products.find(x=>x.id===pid);
  if(!p){showToast('Elige un producto','error');return}
  const red=g('social-red').value;
  const estilo=g('social-estilo').value;
  const btn=g('btn-gen-social');
  btn.disabled=true;btn.textContent='Generando...';

  const estilos={
    vendedor:'estilo vendedor persuasivo, con una oferta atractiva y un llamado claro a comprar o escribir por WhatsApp',
    educativo:'estilo educativo, dando un consejo de belleza útil relacionado con el producto',
    emocional:'estilo emocional que conecta con los sentimientos y la confianza de la clienta',
    divertido:'estilo divertido, fresco y juvenil, con humor ligero'
  };
  const redInfo=red==='instagram'
    ? 'Instagram: incluye emojis, un texto atractivo y al final entre 8 y 12 hashtags relevantes de belleza en español y Colombia'
    : 'Facebook: texto un poco más largo y conversacional, con emojis moderados y menos hashtags (3-5)';

  const prompt=`Eres la community manager de Artemisa Beauty, tienda de belleza colombiana. Crea una publicación para ${redInfo}.

Producto: "${p.name}"
Categoría: ${p.cat}${p.subcat?' - '+p.subcat:''}
Precio: $${(p.price||0).toLocaleString('es-CO')}
${p.desc?'Descripción: '+p.desc:''}
WhatsApp de contacto: 3107809662

Usa un ${estilos[estilo]}. Escribe SOLO el texto de la publicación listo para copiar y pegar, sin explicaciones ni comillas. Español colombiano.`;

  try{
    const res=await fetchAdmin('/api/generar-descripcion',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nombre:prompt,categoria:p.cat})
    });
    const data=await res.json();
    const texto=(data.descripcion||'').trim();
    if(!texto)throw new Error();
    g('social-texto').value=texto;
    g('social-resultado').style.display='block';
  }catch(e){
    showToast('Error al generar. Intenta de nuevo.','error');
  }
  btn.disabled=false;btn.textContent='✨ Generar publicación';
}

function copiarPublicacion(){
  const texto=g('social-texto').value;
  if(!texto){showToast('Primero genera una publicación','error');return}
  navigator.clipboard.writeText(texto).then(()=>{
    showToast('✓ Texto copiado, pégalo en tu red','success');
  }).catch(()=>{
    g('social-texto').select();
    document.execCommand('copy');
    showToast('✓ Texto copiado','success');
  });
}

// ══ NEWSLETTER ══
// Valida que sea un correo legible de verdad (no deja meter cosas raras ni código)
function esEmailValido(email){
  return /^[^\s@<>"'(){}\[\]\\/]+@[^\s@<>"'(){}\[\]\\/]+\.[A-Za-z]{2,}$/.test(email) && email.length<=120;
}
async function registrarSuscriptor(inputId){
  const inp=g(inputId); if(!inp)return;
  const email=inp.value.trim().toLowerCase();
  if(!esEmailValido(email)){ showToast('Ingresa un correo válido (ej: nombre@gmail.com)','error'); return; }
  try{
    // Usamos el correo como ID del documento → evita duplicados automáticamente.
    // Si ya existe, las reglas de Firebase impiden sobrescribirlo (permission-denied) = ya está inscrito.
    await fdb.collection('suscriptores').doc(email).set({email,fecha:new Date().toISOString()});
    showToast('¡Gracias por suscribirte! 🌸','success');
    inp.value='';
  }catch(e){
    if(e && e.code==='permission-denied'){ showToast('Este correo ya está suscrito 🌸','success'); inp.value=''; }
    else { showToast('Error al guardar correo','error'); console.error(e); }
  }
}
async function handleNewsletter(){ return registrarSuscriptor('nl-email'); }
async function handleNewsletterInicio(){ return registrarSuscriptor('nl-email-inicio'); }

// ══ ADMIN ══
const ADMIN_EMAILS=['silverbullet746@gmail.com','ballesteroscamila502@gmail.com'];
function esCorreoAdmin(email){return ADMIN_EMAILS.includes(String(email||'').trim().toLowerCase());}
// ══ POLÍTICAS Y DEVOLUCIONES ══
const POLITICAS={
  contacto:{titulo:'Información de contacto',html:`
    <p>¿Tienes preguntas, necesitas ayuda con un pedido o quieres saber más sobre nuestros productos? Estamos para ayudarte.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Datos de contacto</h3>
    <p><strong>Nombre comercial:</strong> Artemisa Beauty<br>
    <strong>WhatsApp / Teléfono:</strong> +57 310 780 9662<br>
    <strong>Correo:</strong> contactoartemisajyc@gmail.com<br>
    <strong>Sitio web:</strong> www.artemisabeauty.com</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Horario de atención</h3>
    <p>Lunes a domingo, 8:00 a.m. a 6:00 p.m.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Datos del negocio</h3>
    <p>Razón social: Artemisa Beauty · NIT: 1012448143-3 · Bogotá, Colombia</p>`},
  envios:{titulo:'Política de envíos',html:`
    <h3 style="color:var(--primary);font-size:15px;margin:0 0 8px">Procesamiento de pedidos</h3>
    <p>Todos los pedidos se procesan y envían en un plazo de <strong>1 a 3 días hábiles</strong> después de la confirmación del pago. Los pedidos de fines de semana o festivos se procesan el siguiente día hábil.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Métodos de envío</h3>
    <p>Trabajamos con <strong>varias transportadoras aliadas a nivel nacional</strong>. La transportadora asignada depende de tu ubicación y del tipo de producto, buscando la opción más rápida y confiable para tu zona.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Tiempos de entrega</h3>
    <p>• <strong>Ciudades principales:</strong> 2 a 4 días hábiles.<br>
    • <strong>Otras ciudades y zonas remotas:</strong> 3 a 7 días hábiles.</p>
    <p>Estos tiempos son aproximados y pueden variar por clima, festivos o fuerza mayor. Te enviaremos el <strong>número de guía</strong> para rastrear tu paquete.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Costos de envío</h3>
    <p>El costo se calcula al finalizar la compra según el peso, las dimensiones y la dirección de entrega. El valor se informa antes de confirmar la compra.</p>`},
  devoluciones:{titulo:'Devoluciones y reembolsos',html:`
    <p>En Artemisa Beauty nos apegamos al <strong>Estatuto del Consumidor (Ley 1480 de 2011)</strong> para garantizar tus derechos.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">1. Derecho de retracto</h3>
    <p>Puedes retractarte en un plazo máximo de <strong>cinco (5) días hábiles</strong> desde la entrega. El producto debe estar sin usar, sin abrir, con empaque, etiquetas y sellos. El costo de la devolución lo asume el cliente. Te reembolsamos el 100% en un máximo de 30 días calendario.</p>
    <p><em>Excepciones:</em> no aplica para productos de cuidado personal abiertos o usados (por higiene), derma rollers desprecintados ni productos personalizados.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">2. Garantía legal</h3>
    <p>Cubre defectos de calidad o funcionamiento. <strong>Garantía: 1 mes para productos genéricos y 6 meses para marcas específicas.</strong> Si tu producto falla, contáctanos por WhatsApp con fotos o video. Tienes derecho a reparación, cambio o devolución del dinero. En garantía, el costo del transporte lo asume Artemisa Beauty.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Recomendaciones</h3>
    <p>Conserva tu comprobante de pago y sigue las instrucciones de uso del producto.</p>
    <div style="text-align:center;margin-top:20px">
      <button onclick="solicitarDevolucion()" style="background:#25D366;color:#fff;border:none;padding:12px 24px;border-radius:25px;font-size:14px;font-weight:600;cursor:pointer;font-family:var(--sans)">📲 Solicitar devolución por WhatsApp</button>
    </div>`},
  privacidad:{titulo:'Política de privacidad',html:`
    <p>Esta política describe cómo Artemisa Beauty recopila, usa y protege tu información personal, conforme a la <strong>Ley 1581 de 2012</strong> de Colombia.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Qué recopilamos</h3>
    <p>Datos de contacto (nombre, dirección, teléfono, correo), información de tus pedidos y comunicaciones con nosotros. Los pagos se procesan por <strong>Mercado Pago</strong>; no almacenamos datos de tu tarjeta.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Cómo la usamos</h3>
    <p>Para procesar y entregar tus pedidos, brindarte atención al cliente, enviarte ofertas (con tu consentimiento) y cumplir obligaciones legales.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Con quién la compartimos</h3>
    <p>Solo con quienes hacen posible el servicio: Mercado Pago (pagos), transportadoras (envíos) y proveedores de tecnología. <strong>Nunca vendemos tu información.</strong></p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Tus derechos</h3>
    <p>Puedes conocer, actualizar, rectificar o eliminar tus datos escribiéndonos a contactoartemisajyc@gmail.com o al WhatsApp 310 780 9662.</p>
    <p style="margin-top:16px;color:#888;font-size:12px">Artemisa Beauty · NIT 1012448143-3 · Bogotá, Colombia</p>`},
  terminos:{titulo:'Términos y condiciones',html:`
    <p>Al comprar en Artemisa Beauty (www.artemisabeauty.com) aceptas estos términos, regidos por las leyes de Colombia.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Pedidos y pagos</h3>
    <p>Al hacer un pedido realizas una oferta de compra; se confirma al recibir el pago. Los precios pueden cambiar sin previo aviso y no incluyen el envío (se informa antes de pagar). Los pagos se procesan de forma segura por Mercado Pago.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Productos</h3>
    <p>Hacemos lo posible por mostrar los productos con precisión; los colores pueden variar según tu pantalla. Podemos corregir errores de precio o descripción y cancelar pedidos con información errónea.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Propiedad intelectual</h3>
    <p>La marca, el logo, textos e imágenes son propiedad de Artemisa Beauty. No pueden usarse sin autorización.</p>
    <h3 style="color:var(--primary);font-size:15px;margin:18px 0 8px">Devoluciones y garantía</h3>
    <p>Sujetas a nuestra Política de Devoluciones y al Estatuto del Consumidor (Ley 1480 de 2011).</p>
    <p style="margin-top:16px;color:#888;font-size:12px">Artemisa Beauty · NIT 1012448143-3 · Bogotá, Colombia</p>`}
};

function abrirPolitica(key){
  const p=POLITICAS[key];if(!p)return;
  g('politica-titulo').textContent=p.titulo;
  g('politica-contenido').innerHTML=p.html;
  g('politica-overlay').style.display='flex';
}
function cerrarPolitica(){g('politica-overlay').style.display='none';}

function solicitarDevolucion(){
  const msg=`Hola Artemisa Beauty 🌸, quiero solicitar una *devolución o cancelación* de mi pedido.\n\n`+
    `Por favor indícame:\n`+
    `• Nombre:\n`+
    `• Número de pedido o fecha de compra:\n`+
    `• Producto(s):\n`+
    `• Motivo: (¿es por un daño/falla del producto, o por decisión propia?)\n\n`+
    `*Si es por daño o falla, adjunta por favor fotos o video del producto.*`;
  window.open('https://wa.me/573107809662?text='+encodeURIComponent(msg),'_blank');
}

function goAdmin(){ if(g('login-screen')){ if(g('store'))g('store').style.display='none'; g('login-screen').style.display='flex'; } else { window.location.href='admin.html'; } }
// Acceso secreto al admin desde móvil: tocar el logo del footer 5 veces
let _tapsLogo=0,_tapTimer=null;
function tocarLogoAdmin(){
  _tapsLogo++;
  clearTimeout(_tapTimer);
  _tapTimer=setTimeout(()=>{_tapsLogo=0;},1500);
  if(_tapsLogo>=5){_tapsLogo=0;goAdmin();}
}

function loginConGoogle(){
  if(!window.firebase||!firebase.auth){showToast('Cargando... intenta de nuevo','error');return}
  const provider=new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(provider).then(result=>{
    const email=result.user.email;
    if(esCorreoAdmin(email)){
      sessionStorage.setItem('adminLoggedIn','true');
      g('login-screen').style.display='none';
      g('admin').style.display='block';
      renderAdminTable();updateDash();abrirDesdeEnlace();
    }else{
      g('login-err').style.display='block';
      firebase.auth().signOut();
    }
  }).catch(err=>{
    if(err.code!=='auth/popup-closed-by-user') showToast('Error al iniciar sesión','error');
  });
}

function doLogout(){
  sessionStorage.removeItem('adminLoggedIn');
  if(window.firebase&&firebase.auth) firebase.auth().signOut();
  if(g('admin')&&g('store')){ g('admin').style.display='none'; g('store').style.display='block'; }
  else { window.location.href='index.html'; }
}

function recargarAdmin(){
  limpiarCacheProductos();
  cargarProductosFirebase();
  cargarContenidoFirebase();
  cargarColoresFirebase();
  cargarReviewsFirebase();
  showToast('Panel actualizado ✓','success');
}

// Mantener sesión al recargar — SOLO si de verdad está autenticado con Google como el correo admin
window.addEventListener('load',()=>{
  if(!window.firebase||!firebase.auth)return;
  firebase.auth().onAuthStateChanged(user=>{
    const queriaAdmin=sessionStorage.getItem('adminLoggedIn')==='true';
    if(queriaAdmin && user && esCorreoAdmin(user.email) && g('admin')){
      if(g('store'))g('store').style.display='none';
      if(g('login-screen'))g('login-screen').style.display='none';
      g('admin').style.display='block';
      renderAdminTable();updateDash();abrirDesdeEnlace();
    }else if(queriaAdmin){
      // la sesión ya no es válida: limpiar la marca
      sessionStorage.removeItem('adminLoggedIn');
    }
  });
});

// Enlace desde el bot de Telegram: admin.html#vtex=123 o #fala=123 abre esa ventana del producto con todo listo
async function abrirDesdeEnlace(){
  const m=String(location.hash||'').match(/^#(vtex|fala)=(\d{1,9})$/); if(!m) return;
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){}
  const id=Number(m[2]);
  for(let i=0;i<20&&!products.length;i++) await new Promise(r=>setTimeout(r,500));
  // Si se acaba de crear desde el bot puede no estar en la lista guardada: se lee directo
  try{ const d=await fdb.collection('productos').doc(String(id)).get();
    if(d.exists){ const nuevo=d.data(), i=products.findIndex(x=>x.id===id); if(i>=0) products[i]=Object.assign({},products[i],nuevo); else{ products.push(nuevo); renderAdminTable(); } limpiarCacheProductos(); } }catch(e){}
  if(!products.find(x=>x.id===id)){ showToast('No encontré el producto '+id,'error'); return; }
  showPanel('products',null);
  if(m[1]==='vtex') abrirVtex(id); else abrirFalabella(id);
}

// ============ CUENTAS DE CLIENTES (solo tienda) ============
let _cliente=null;

function guardarClienteDoc(user){
  if(!user) return;
  const correo=(user.email||'').toLowerCase();
  try{
    fdb.collection('clientes').doc(user.uid).set({
      nombre:user.displayName||'',
      email:correo,
      actualizado:new Date().toISOString()
    },{merge:true});
  }catch(e){}
  // También lo sumamos a suscriptores para el newsletter (su propio correo)
  if(correo){
    try{
      fdb.collection('suscriptores').doc(correo).set({
        email:correo, nombre:user.displayName||'', origen:'cuenta', fecha:new Date().toISOString()
      },{merge:true});
    }catch(e){}
  }
}

function actualizarBotonCuenta(){
  const b=g('btn-cuenta'); if(!b) return;
  b.title = _cliente ? ('Mi cuenta: '+(_cliente.email||'')) : 'Mi cuenta';
  const icono='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-5 0-9 2.6-9 6v1h18v-1c0-3.4-4-6-9-6Z" fill="currentColor"/></svg>';
  const punto=_cliente?'<span style="position:absolute;top:-1px;right:-1px;width:12px;height:12px;background:#2ecc71;border:2px solid #fff;border-radius:50%"></span>':'';
  b.innerHTML=icono+punto;
}

function abrirCuenta(){ const m=g('cuenta-modal'); if(!m)return; m.style.display='flex'; renderCuenta(); }
function cerrarCuenta(){ const m=g('cuenta-modal'); if(m) m.style.display='none'; }

function renderCuenta(){
  const c=g('cuenta-body'); if(!c) return;
  if(_cliente){
    const nom=escHtml((_cliente.displayName||_cliente.email||'cliente').split(' ')[0]||'cliente');
    c.innerHTML=`
      <h2 style="font-family:var(--serif);font-weight:400;margin:0 0 3px;color:var(--black)">Hola, ${nom}</h2>
      <p style="color:#999;font-size:13px;margin:0 0 ${(_cliente.emailVerified===false)?'12px':'20px'}">${escHtml(_cliente.email||'')}</p>
      ${(_cliente.emailVerified===false)?`<div style="background:#fff8e1;border:1px solid #ffe0a3;border-radius:10px;padding:10px 12px;font-size:12px;color:#8a6d3b;margin-bottom:18px;line-height:1.5">✉️ Verifica tu correo para confirmar tu cuenta. <a href="#" onclick="reenviarVerificacion();return false" style="color:var(--primary);font-weight:700;text-decoration:none">Reenviar correo</a></div>`:''}
      <div style="display:flex;gap:6px;margin-bottom:20px">
        <button id="ctab-envio" onclick="verTabCuenta('envio')" style="flex:1;padding:9px 6px;border-radius:30px;border:none;background:var(--primary);color:#fff;font-size:12px;font-weight:600;cursor:pointer">📦 Mi envío</button>
        <button id="ctab-nuevo" onclick="verTabCuenta('nuevo')" style="flex:1;padding:9px 6px;border-radius:30px;border:1px solid #ddd;background:#fff;color:#555;font-size:12px;font-weight:600;cursor:pointer">Reclamo</button>
        <button id="ctab-mis" onclick="verTabCuenta('mis')" style="flex:1;padding:9px 6px;border-radius:30px;border:1px solid #ddd;background:#fff;color:#555;font-size:12px;font-weight:600;cursor:pointer">Mis reclamos</button>
      </div>
      <div id="cuenta-tab"></div>
      <button onclick="logoutCliente()" style="margin-top:20px;width:100%;background:none;border:1px solid #e5e5e5;border-radius:40px;padding:11px;font-size:13px;color:#777;cursor:pointer">Cerrar sesión</button>`;
    verTabCuenta('envio');
  } else {
    c.innerHTML=`
      <h2 style="font-family:var(--serif);font-weight:400;margin:0 0 6px;color:var(--black)">Mi cuenta</h2>
      <p style="color:#999;font-size:13px;margin:0 0 20px">Entra para hacer seguimiento y reclamos de tus pedidos.</p>
      <button onclick="loginClienteGoogle()" style="width:100%;background:#fff;border:1px solid #ccc;border-radius:40px;padding:12px;font-size:14px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:9px;margin-bottom:18px">
        <img src="https://www.google.com/favicon.ico" width="17" height="17" alt="" style="display:block"> Continuar con Google
      </button>
      <div style="text-align:center;color:#bbb;font-size:11.5px;margin-bottom:16px;letter-spacing:.05em">— o con tu correo —</div>
      <input id="cl-email" type="email" autocomplete="email" placeholder="Correo" style="width:100%;padding:11px;border:1px solid #ddd;border-radius:10px;margin-bottom:9px;font-size:14px;box-sizing:border-box">
      <input id="cl-pass" type="password" autocomplete="current-password" placeholder="Contraseña" style="width:100%;padding:11px;border:1px solid #ddd;border-radius:10px;margin-bottom:12px;font-size:14px;box-sizing:border-box">
      <div id="cl-err" style="display:none;color:#c0392b;font-size:12.5px;margin-bottom:10px"></div>
      <button onclick="loginClienteEmail()" style="width:100%;background:var(--primary);color:#fff;border:none;border-radius:40px;padding:12px;font-size:14px;font-weight:700;cursor:pointer;margin-bottom:9px">Entrar</button>
      <button onclick="registrarClienteEmail()" style="width:100%;background:none;border:none;color:var(--primary);font-size:13px;cursor:pointer;text-decoration:underline">Crear cuenta nueva</button>`;
  }
}

function _clErr(msg){ const e=g('cl-err'); if(e){ e.textContent=msg; e.style.display='block'; } }

function loginClienteGoogle(){
  if(!window.firebase||!firebase.auth){showToast('Cargando... intenta de nuevo','error');return}
  const provider=new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(provider).then(()=>{ /* onAuthStateChanged actualiza la UI */ })
    .catch(err=>{ if(err.code!=='auth/popup-closed-by-user') _clErr('No se pudo iniciar con Google.'); });
}

function loginClienteEmail(){
  const em=(g('cl-email').value||'').trim(), pw=g('cl-pass').value||'';
  if(!em||!pw){ _clErr('Escribe correo y contraseña.'); return; }
  firebase.auth().signInWithEmailAndPassword(em,pw)
    .catch(err=>{
      if(err.code==='auth/operation-not-allowed') _clErr('El acceso por correo aún no está activado.');
      else if(err.code==='auth/wrong-password'||err.code==='auth/user-not-found'||err.code==='auth/invalid-credential') _clErr('Correo o contraseña incorrectos.');
      else _clErr('No se pudo entrar. Revisa los datos.');
    });
}

function registrarClienteEmail(){
  const em=(g('cl-email').value||'').trim(), pw=g('cl-pass').value||'';
  if(!em||pw.length<6){ _clErr('Usa un correo válido y contraseña de 6+ caracteres.'); return; }
  firebase.auth().createUserWithEmailAndPassword(em,pw)
    .then(cred=>{
      try{ cred.user.sendEmailVerification(); }catch(e){}
      showToast('Cuenta creada ✓ Te enviamos un correo de verificación','success');
    })
    .catch(err=>{
      if(err.code==='auth/operation-not-allowed') _clErr('El registro por correo aún no está activado.');
      else if(err.code==='auth/email-already-in-use') _clErr('Ese correo ya tiene cuenta. Intenta entrar.');
      else if(err.code==='auth/weak-password') _clErr('La contraseña debe tener 6+ caracteres.');
      else _clErr('No se pudo crear la cuenta.');
    });
}

function reenviarVerificacion(){
  const u=firebase.auth().currentUser;
  if(!u){ return; }
  u.sendEmailVerification()
    .then(()=>showToast('Correo de verificación reenviado ✓','success'))
    .catch(()=>showToast('Espera un momento antes de volver a intentar','error'));
}

function logoutCliente(){
  if(window.firebase&&firebase.auth) firebase.auth().signOut();
  cerrarCuenta();
}

function verTabCuenta(tab){
  const be=g('ctab-envio'), bn=g('ctab-nuevo'), bm=g('ctab-mis'), cont=g('cuenta-tab');
  if(!cont) return;
  if(be&&bn&&bm){
    const base='flex:1;padding:9px 6px;border-radius:30px;font-size:12px;font-weight:600;cursor:pointer;';
    const on='background:var(--primary);color:#fff;border:none;', off='background:#fff;color:#555;border:1px solid #ddd;';
    be.style.cssText=base+(tab==='envio'?on:off);
    bn.style.cssText=base+(tab==='nuevo'?on:off);
    bm.style.cssText=base+(tab==='mis'?on:off);
  }
  if(tab==='envio'){
    cont.innerHTML='<p style="color:#999;font-size:13px;text-align:center;padding:14px">Cargando tus pedidos…</p>';
    cargarMisPedidos();
  } else if(tab==='nuevo'){
    cont.innerHTML=`
      <input id="rc-pedido" placeholder="N.º de pedido (opcional)" style="width:100%;padding:11px;border:1px solid #ddd;border-radius:10px;margin-bottom:9px;font-size:14px;box-sizing:border-box">
      <select id="rc-motivo" style="width:100%;padding:11px;border:1px solid #ddd;border-radius:10px;margin-bottom:9px;font-size:14px;box-sizing:border-box;background:#fff">
        <option value="">Motivo del reclamo…</option>
        <option>Producto llegó dañado</option>
        <option>Producto equivocado</option>
        <option>Nunca llegó el pedido</option>
        <option>Demora en el envío</option>
        <option>Cobro incorrecto</option>
        <option>Otro</option>
      </select>
      <textarea id="rc-desc" rows="4" placeholder="Cuéntanos qué pasó…" style="width:100%;padding:11px;border:1px solid #ddd;border-radius:10px;margin-bottom:10px;font-size:14px;box-sizing:border-box;resize:vertical"></textarea>
      <div id="rc-err" style="display:none;color:#c0392b;font-size:12.5px;margin-bottom:8px"></div>
      <button onclick="enviarReclamo()" style="width:100%;background:var(--primary);color:#fff;border:none;border-radius:40px;padding:12px;font-size:14px;font-weight:700;cursor:pointer">Enviar reclamo</button>`;
  } else {
    cont.innerHTML='<p style="color:#999;font-size:13px;text-align:center;padding:14px">Cargando…</p>';
    cargarMisReclamos();
  }
}

function enviarReclamo(){
  if(!_cliente){ showToast('Entra a tu cuenta primero','error'); return; }
  const motivo=(g('rc-motivo').value||'').trim();
  const desc=(g('rc-desc').value||'').trim();
  const ped=(g('rc-pedido').value||'').trim();
  const err=g('rc-err');
  if(!motivo){ if(err){err.textContent='Elige un motivo.';err.style.display='block';} return; }
  if(desc.length<5){ if(err){err.textContent='Describe un poco qué pasó.';err.style.display='block';} return; }
  const btn=event&&event.target; if(btn){btn.disabled=true;btn.textContent='Enviando…';}
  fdb.collection('reclamos').add({
    uid:_cliente.uid,
    cliente:_cliente.displayName||'',
    email:(_cliente.email||'').toLowerCase(),
    pedido:ped,
    motivo:motivo,
    descripcion:desc,
    estado:'🕓 Nuevo',
    fecha:new Date().toISOString()
  }).then(()=>{
    showToast('Reclamo enviado ✓ Te contactaremos pronto','success');
    verTabCuenta('mis');
  }).catch(()=>{
    showToast('No se pudo enviar. Intenta de nuevo','error');
    if(btn){btn.disabled=false;btn.textContent='Enviar reclamo';}
  });
}

function cargarMisReclamos(){
  const cont=g('cuenta-tab'); if(!cont||!_cliente) return;
  fdb.collection('reclamos').where('uid','==',_cliente.uid).get().then(snap=>{
    const arr=[]; snap.forEach(d=>arr.push(d.data()));
    arr.sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''));
    if(!arr.length){ cont.innerHTML='<p style="color:#999;font-size:13px;text-align:center;padding:20px 10px">Aún no tienes reclamos.</p>'; return; }
    cont.innerHTML=arr.map(r=>`
      <div style="border:1px solid #eee;border-radius:12px;padding:13px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
          <b style="font-size:13.5px;color:var(--black)">${escHtml(r.motivo||'Reclamo')}</b>
          <span style="font-size:11.5px;color:#888">${escHtml(r.estado||'')}</span>
        </div>
        ${r.pedido?`<div style="font-size:11.5px;color:#aaa;margin-bottom:4px">Pedido: ${escHtml(r.pedido)}</div>`:''}
        <div style="font-size:12.5px;color:#666;line-height:1.5">${escHtml(r.descripcion||'')}</div>
        ${r.respuesta?`<div style="margin-top:8px;padding:8px 10px;background:#faf3f6;border-radius:8px;font-size:12.5px;color:#444"><b>Respuesta:</b> ${escHtml(r.respuesta)}</div>`:''}
        <div style="font-size:10.5px;color:#bbb;margin-top:6px">${new Date(r.fecha).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'})}</div>
      </div>`).join('');
  }).catch(()=>{ cont.innerHTML='<p style="color:#c0392b;font-size:13px;text-align:center;padding:14px">No se pudieron cargar.</p>'; });
}

function cargarMisPedidos(){
  const cont=g('cuenta-tab'); if(!cont||!_cliente) return;
  const correo=(_cliente.email||'').toLowerCase();
  // Por seguridad, solo se muestran pedidos si el correo de la cuenta está verificado
  if(!_cliente.emailVerified){
    cont.innerHTML='<p style="color:#999;font-size:13px;text-align:center;padding:20px 10px;line-height:1.6">Para ver tus pedidos, primero verifica tu correo con el enlace que te enviamos.<br><button onclick="reenviarVerificacion()" style="margin-top:10px;border:1px solid #ddd;background:#fff;border-radius:20px;padding:7px 14px;cursor:pointer;font-size:12px">Reenviar correo de verificación</button></p>';
    return;
  }
  fdb.collection('pedidos').where('email','==',correo).get().then(snap=>{
    const arr=[]; snap.forEach(d=>arr.push({id:d.id,...d.data()}));
    arr.sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''));
    if(!arr.length){
      cont.innerHTML='<p style="color:#999;font-size:13px;text-align:center;padding:20px 10px;line-height:1.6">No encontramos pedidos a nombre de este correo.<br><span style="font-size:11.5px;color:#bbb">Usa el mismo correo con el que hiciste la compra.</span></p>';
      return;
    }
    cont.innerHTML=arr.map(p=>`
      <div style="border:1px solid #eee;border-radius:12px;padding:13px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <b style="font-size:12.5px;color:#aaa">#${escHtml(p.id.slice(-6).toUpperCase())}</b>
          <span style="font-size:12px;font-weight:600;color:var(--primary)">${escHtml(p.estado||'En proceso')}</span>
        </div>
        <div style="font-size:12.5px;color:#666;line-height:1.5;margin-bottom:6px">${escHtml(p.productos||'')}</div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:11px;color:#bbb">${p.fecha?new Date(p.fecha).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'}):''}</span>
          <b style="font-size:13px;color:var(--black)">${escHtml(p.total||'')}</b>
        </div>
      </div>`).join('');
  }).catch(()=>{ cont.innerHTML='<p style="color:#c0392b;font-size:13px;text-align:center;padding:14px">No se pudieron cargar tus pedidos.</p>'; });
}

// Escucha de sesión del CLIENTE — solo corre en la tienda (donde existe el botón de cuenta)
window.addEventListener('load',()=>{
  if(!g('btn-cuenta')||!window.firebase||!firebase.auth) return;
  firebase.auth().onAuthStateChanged(user=>{
    // Cualquier cuenta logueada (incluida la tuya de Google) es cliente en la tienda.
    // Esto NO da acceso al panel: el panel se protege aparte con esCorreoAdmin.
    if(user){
      _cliente=user;
      guardarClienteDoc(user);
    } else {
      _cliente=null;
    }
    actualizarBotonCuenta();
    if(g('cuenta-modal') && g('cuenta-modal').style.display==='flex') renderCuenta();
  });
});

// ---- Reclamos en el panel admin ----
function cargarReclamosAdmin(){
  const cont=g('rec-lista'), cnt=g('rec-count');
  if(!cont) return;
  cont.innerHTML='<p style="color:var(--gray);font-size:13px">Cargando…</p>';
  fdb.collection('reclamos').get().then(snap=>{
    const arr=[]; snap.forEach(d=>arr.push({id:d.id,...d.data()}));
    arr.sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''));
    const abiertos=arr.filter(r=>!/resuelto/i.test(r.estado||'')).length;
    if(cnt) cnt.textContent=arr.length+' reclamo(s) · '+abiertos+' sin resolver';
    if(!arr.length){ cont.innerHTML='<p style="color:var(--gray);font-size:13px">No hay reclamos todavía.</p>'; return; }
    cont.innerHTML=arr.map(r=>`
      <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:16px;margin-bottom:12px;max-width:720px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px">
          <div>
            <b style="font-size:14px">${escHtml(r.motivo||'Reclamo')}</b>
            <div style="font-size:12px;color:var(--gray);margin-top:2px">${escHtml(r.cliente||'')} · ${escHtml(r.email||'')}${r.pedido?' · Pedido '+escHtml(r.pedido):''}</div>
          </div>
          <span style="font-size:11.5px;color:#777;white-space:nowrap">${new Date(r.fecha).toLocaleDateString('es-CO',{day:'2-digit',month:'short'})}</span>
        </div>
        <div style="font-size:13px;color:#444;line-height:1.55;margin-bottom:10px">${escHtml(r.descripcion||'')}</div>
        ${r.respuesta?`<div style="padding:8px 10px;background:#f6faf6;border-radius:6px;font-size:12.5px;color:#444;margin-bottom:10px"><b>Tu respuesta:</b> ${escHtml(r.respuesta)}</div>`:''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select onchange="cambiarEstadoReclamo('${r.id}',this.value)" style="padding:7px;border:1px solid var(--border);border-radius:6px;font-size:12.5px">
            ${['🕓 Nuevo','🔧 En proceso','✅ Resuelto'].map(e=>`<option ${r.estado===e?'selected':''}>${e}</option>`).join('')}
          </select>
          <button class="a-btn-outline" onclick="responderReclamo('${r.id}')" style="font-size:12.5px">✍️ Responder</button>
          <button class="a-btn-outline" onclick="borrarReclamo('${r.id}')" style="font-size:12.5px;color:#c0392b">🗑</button>
        </div>
      </div>`).join('');
  }).catch(()=>{ cont.innerHTML='<p style="color:#c0392b;font-size:13px">No se pudieron cargar los reclamos.</p>'; });
}
function cambiarEstadoReclamo(id,estado){
  fdb.collection('reclamos').doc(id).update({estado}).then(()=>showToast('Estado actualizado ✓','success'))
    .catch(()=>showToast('No se pudo actualizar','error'));
}
function responderReclamo(id){
  const txt=prompt('Escribe la respuesta para el cliente:');
  if(txt==null||!txt.trim()) return;
  fdb.collection('reclamos').doc(id).update({respuesta:txt.trim()}).then(()=>{showToast('Respuesta guardada ✓','success');cargarReclamosAdmin();})
    .catch(()=>showToast('No se pudo guardar','error'));
}
function borrarReclamo(id){
  if(!confirm('¿Borrar este reclamo?')) return;
  fdb.collection('reclamos').doc(id).delete().then(()=>{showToast('Reclamo borrado','success');cargarReclamosAdmin();})
    .catch(()=>showToast('No se pudo borrar','error'));
}

function showPanel(id,el){
  document.querySelectorAll('.admin-panel').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.admin-nav-item').forEach(n=>n.classList.remove('active'));
  const panel=g('panel-'+id);if(panel)panel.classList.add('active');
  if(el)el.classList.add('active');
  document.querySelectorAll('.amn-item').forEach(n=>{
    n.classList.toggle('active',(n.getAttribute('onclick')||'').includes("'"+id+"'"));
  });
  if(id==='subscribers') cargarSuscriptores();
  if(id==='reclamos') cargarReclamosAdmin();
  if(id==='falabella') cargarFalabellaEstado();
  if(id==='vtexprecios'&&!_vpItems.length) cargarVtexPrecios();
  if(id==='pedidosaddi') cargarPedidosAddi();
  if(id==='orders') cargarPedidos();
  if(id==='config') cargarCuponesFirebase();
  if(id==='comments') cargarComentariosAdmin();
  if(id==='config'){renderCategorias();renderSubcategorias();renderEnviosConfig();}
  if(id==='social')llenarSelectSocial();
  if(id==='imagenes'){llenarSelectImagenes();setTimeout(dibujarImagenPost,100);}
  if(id==='import'||id==='products'){actualizarSelectSubcats();actualizarSelectCats();}
  if(id==='products')escanearImagenes();
}
function showPanelMobile(id,el){
  document.querySelectorAll('.admin-nav-item').forEach(n=>{
    n.classList.toggle('active',(n.getAttribute('onclick')||'').includes("'"+id+"'"));
  });
  showPanel(id,null);
  document.querySelectorAll('.amn-item').forEach(n=>n.classList.remove('active'));
  if(el)el.classList.add('active');
}
function updateDash(){
  const dp=g('dash-prods'), dc=g('dash-cats');
  if(dp) dp.textContent=products.length;
  if(dc) dc.textContent=[...new Set(products.map(p=>p.cat))].length;
}
let imgsRotas=new Set(); // ids de productos con la foto caída (persiste para el filtro y el aviso)
let filtroEspecial='';
function filtrarEspecial(v){filtroEspecial=v;renderAdminTable();}
let ordenInv='';
function ordenarInventario(v){ordenInv=v;renderAdminTable();}
function aplicarOrdenInv(arr){
  const a=arr.slice();
  const num=p=>typeof p.price==='number'?p.price:0;
  const stk=p=>typeof p.cantidad==='number'?p.cantidad:999999;
  switch(ordenInv){
    case 'nombre-az': a.sort((x,y)=>(x.name||'').localeCompare(y.name||'','es')); break;
    case 'nombre-za': a.sort((x,y)=>(y.name||'').localeCompare(x.name||'','es')); break;
    case 'precio-asc': a.sort((x,y)=>num(x)-num(y)); break;
    case 'precio-desc': a.sort((x,y)=>num(y)-num(x)); break;
    case 'stock-asc': a.sort((x,y)=>stk(x)-stk(y)); break;
    case 'stock-desc': a.sort((x,y)=>stk(y)-stk(x)); break;
    case 'categoria': a.sort((x,y)=>(x.cat||'').localeCompare(y.cat||'','es')||(x.name||'').localeCompare(y.name||'','es')); break;
    case 'nuevo': a.sort((x,y)=>(Number(y.id)||0)-(Number(x.id)||0)); break;
    case 'antiguo': a.sort((x,y)=>(Number(x.id)||0)-(Number(y.id)||0)); break;
  }
  return a;
}
function etiquetaRota(){return ' <span style="font-size:10px;background:#fff0f0;color:#c0392b;border:1px solid #f3c0c0;padding:2px 7px;border-radius:10px;font-weight:700;white-space:nowrap">⚠️ Foto caída</span>';}
function renderAdminTable(){
  const tablaAdmin=g('admin-prod-table');
  if(!tablaAdmin) return; // en la tienda no hay tabla: no hacer nada (antes fallaba y cortaba la carga)
  const avi=g('aviso-fotos');if(avi)avi.style.display='none';
  // Filtro rápido de gestión
  let lista=products;
  if(filtroEspecial==='stock')lista=products.filter(p=>estaAgotado(p));
  else if(filtroEspecial==='imagen')lista=products.filter(p=>!p.img||imgsRotas.has(p.id));
  lista=aplicarOrdenInv(lista);
  // Aviso de stock bajo (resumen arriba de la tabla)
  const bajos=products.filter(stockBajo);
  const avisoBajo = bajos.length ? `<tr><td colspan="8" style="background:#fff8e1;color:#8a6d00;font-size:12px;padding:9px 12px;font-weight:600;border-left:3px solid #f0c000">⚠️ ${bajos.length} producto(s) con stock bajo (${STOCK_BAJO} u. o menos): ${bajos.slice(0,10).map(p=>escHtml(p.name)+' ('+p.cantidad+')').join(' · ')}${bajos.length>10?'…':''}</td></tr>` : '';
  g('admin-prod-table').innerHTML=avisoBajo+lista.map(p=>`
    <tr id="fila-${p.id}">
      <td style="text-align:center"><input type="checkbox" class="sel-prod" value="${p.id}" style="width:18px;height:18px;cursor:pointer"></td>
      <td><div class="thumb">${(p.img&&p.img.startsWith('http'))?`<img src="${p.img}" onerror="marcarFotoRota(${p.id},this)">`:(p.img?`<img src="${p.img}">`:(p.emoji||'✨'))}</div></td>
      <td style="font-weight:500">${p.name}<span id="rota-${p.id}"></span>${p.brand?`<div style="font-size:10px;color:var(--gray)">${p.brand}</div>`:''}</td>
      <td style="color:var(--gray);font-size:12px">${p.cat}</td>
      <td>
        <select onchange="cambiarSubcat(${p.id},this.value)" style="font-size:11px;border:1px solid var(--border);padding:3px 6px;border-radius:4px;font-family:var(--sans);outline:none;max-width:130px">
          <option value="">Sin subcat.</option>
          ${p.subcat&&!subcategorias.some(s=>s.toLowerCase()===String(p.subcat).toLowerCase())?`<option value="${p.subcat}" selected>${p.subcat}</option>`:''}
          ${subcategorias.map(s=>`<option value="${s}" ${String(p.subcat||'').toLowerCase()===s.toLowerCase()?'selected':''}>${s}</option>`).join('')}
        </select>
      </td>
      <td><span style="font-size:11px;color:var(--gray)">$</span><input type="number" value="${p.price}" onchange="actualizarPrecioRapido(${p.id},this.value)" onclick="event.stopPropagation()" style="width:82px;font-weight:600;border:1px solid var(--border);border-radius:4px;padding:5px 6px;font-size:13px;font-family:var(--sans);outline:none" title="Edita y sal del campo para guardar"></td>
      <td><span style="font-size:10px;padding:3px 8px;border-radius:20px;font-weight:600;background:${estaAgotado(p)?'#fff0f0':p.stock==='preventa'?'#fff5e0':'#eafbf0'};color:${estaAgotado(p)?'#e53e3e':p.stock==='preventa'?'#d4930a':'#276749'}">${estaAgotado(p)?'❌':p.stock==='preventa'?'⏳':'✅'}</span>${typeof p.cantidad==='number'?`<span style="font-size:10px;color:#888;margin-left:5px">${p.cantidad} u.</span>`:''}${stockBajo(p)?'<span style="font-size:9px;background:#fff3cd;color:#8a6d00;padding:2px 7px;border-radius:10px;margin-left:5px;font-weight:700">⚠️ Bajo</span>':''}${p.oculto?'<span style="font-size:9px;background:#333;color:#fff;padding:2px 6px;border-radius:10px;margin-left:5px">🙈 Oculto</span>':''}</td>
      <td>
        <button class="act-btn" onclick="toggleOcultoProd(${p.id})" title="${p.oculto?'Mostrar en la tienda':'Ocultar de la tienda'}">${p.oculto?'🙈':'👁️'}</button>
        <button class="act-btn" onclick="openModal(${p.id})">✏️</button>
        <button class="act-btn" onclick="abrirFalabella(${p.id})" title="Subir a Falabella" style="background:#aad500;color:#1a1a1a;font-weight:800">F</button>
        <button class="act-btn" onclick="abrirVtex(${p.id})" title="${p.vtex&&Object.keys(p.vtex).length?'Ya está en VTEX · actualizar precio y stock':'Subir a VTEX'}" style="background:${p.vtex&&Object.keys(p.vtex).length?'#b0124a':'#f71963'};color:#fff;font-weight:800">V${p.vtex&&Object.keys(p.vtex).length?'✓':''}</button>
        <button class="act-btn danger" onclick="delProd(${p.id})">🗑️</button>
      </td>
    </tr>`).join('')||`<tr><td colspan="8" style="text-align:center;color:var(--gray);padding:30px">✓ No hay productos ${filtroEspecial==='stock'?'sin stock':filtroEspecial==='imagen'?'sin imagen':''}</td></tr>`;
  // Volver a pintar las etiquetas de las fotos ya detectadas como caídas
  imgsRotas.forEach(id=>{const et=g('rota-'+id);if(et)et.innerHTML=etiquetaRota();});
  actualizarAvisoFotos();
  // Si hay una búsqueda activa, reaplicarla (para que no se "pierda" al refrescar la tabla)
  if(_qPanel)searchProds(_qPanel);
}
// Se llama cuando la foto de un producto no carga (está caída)
function marcarFotoRota(id,imgEl){
  if(imgEl){imgEl.style.display='none';imgEl.parentElement.innerHTML='⚠️';imgEl.parentElement.style.fontSize='18px';}
  const etq=g('rota-'+id);if(etq)etq.innerHTML=etiquetaRota();
  imgsRotas.add(id);
  actualizarAvisoFotos();
}
function actualizarAvisoFotos(){
  const avi=g('aviso-fotos');if(!avi)return;
  const ids=[...imgsRotas].filter(id=>products.some(p=>p.id===id));
  if(!ids.length){avi.style.display='none';return}
  const nombres=ids.map(id=>{const p=products.find(x=>x.id===id);return p?p.name:'';}).filter(Boolean).join(', ');
  avi.innerHTML='⚠️ <b>'+ids.length+' producto'+(ids.length>1?'s':'')+' con la foto caída:</b> '+nombres+'. Edítalo'+(ids.length>1?'s':'')+' y corrige el enlace de la imagen.';
  avi.style.display='block';
}
// Escanea TODAS las fotos de productos en segundo plano (no depende de que la tabla las muestre)
function escanearImagenes(){
  if(!g('admin-prod-table')) return; // solo en el panel (en la tienda descargaría todas las fotos de una)
  imgsRotas.clear();
  products.forEach(p=>{
    if(p.img && String(p.img).startsWith('http')){
      const im=new Image();
      im.onerror=()=>{ imgsRotas.add(p.id); const et=g('rota-'+p.id); if(et)et.innerHTML=etiquetaRota(); actualizarAvisoFotos(); };
      im.src=p.img;
    }
  });
}
async function cambiarSubcat(id,subcat){
  const p=products.find(x=>x.id===id);if(!p)return;
  p.subcat=subcat;
  await guardarProductoFirebase(p);
  updateSubcatFilters();
  showToast('Subcategoría actualizada ✓','success');
}

// ══ BACKUP DE PRODUCTOS ══
function cargarSheetJS(){
  return new Promise((resolve,reject)=>{
    if(window.XLSX){resolve();return;}
    const s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload=()=>resolve();
    s.onerror=()=>reject();
    document.head.appendChild(s);
  });
}

// ══ EXCEL PARA VTEX ══
// Descarga tus productos de la tienda en un Excel con las columnas de la hoja PRODUCTOS_MARKET.
// Ahí completas lo que la tienda no tiene (categoría de VTEX, peso, medidas, INVIMA), marcas APROBADO = SI
// y el menú "VTEX" de la hoja los sube.
let _xlsxLib=null;
function cargarLibreriaExcel(){
  if(window.XLSX) return Promise.resolve();
  if(_xlsxLib) return _xlsxLib;
  _xlsxLib=new Promise((ok,mal)=>{ const sc=document.createElement('script');
    sc.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    sc.onload=()=>ok(); sc.onerror=()=>{ _xlsxLib=null; mal(new Error('xlsx')); }; document.head.appendChild(sc); });
  return _xlsxLib;
}
function _txtPlano(h){ const d=document.createElement('div'); d.innerHTML=String(h||''); return (d.textContent||'').replace(/\n{3,}/g,'\n\n').trim(); }
function _slugRef(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,'').slice(0,10); }
// Medidas aproximadas de la caja/empaque (cm) según el tipo de producto. Peso: 1 kg para todos.
// Son estimadas: se pueden corregir en el Excel antes de subir.
const PESO_VTEX_KG=1;
function estimarMedidas(p, extra){
  const txt=[p.name,extra||'',p.cat,p.subcat].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const desc=_txtPlano(p.desc).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().slice(0,300);
  const t=txt+' '+desc;
  const M=(alto,ancho,largo)=>({alto,ancho,largo});
  // Por volumen (frascos): "60 ml", "120ml", "1000 ml", "250 g"
  const vol=(()=>{ const m=(txt+' '+desc).match(/(\d{1,4}(?:[.,]\d+)?)\s?(ml|cc|g|gr|gramos|mililitros|l|lt|litro)\b/); if(!m) return 0;
    let v=parseFloat(m[1].replace(',','.')); if(/^(l|lt|litro)$/.test(m[2])) v*=1000; return v; })();
  const frasco=v=> v<=15?M(8,4,4): v<=40?M(11,4,4): v<=70?M(14,5,5): v<=130?M(16,6,6): v<=260?M(19,7,7): v<=520?M(22,8,8): M(27,10,10);
  const reglas=[
    [/\bkit\b|combo|\bset\b|estuche/, M(8,16,22)],
    [/secador|blower/, M(30,12,25)],
    [/cepillo (secador|electrico|alisador)|cepillo de aire/, M(36,12,12)],
    [/plancha|alisador|rizador|ondulador|tenaza|bucle/, M(8,10,35)],
    [/maquina|patillera|trimmer|cortadora|afeitadora|shaver|recortador/, M(9,14,22)],
    [/quita ?horquilla|split ?ender/, M(10,8,20)],
    [/derma ?pen|dermapen|micropuncion/, M(5,8,18)],
    [/derma ?roller|dermaroller|roller/, M(4,6,17)],
    [/esmalte|masglo|vogue|top coat|base coat|brillo de unas/, M(8,4,4)],
    [/tinte|igora|coloracion|koleston|decolorante/, M(18,7,4)],
    [/labial|lip|bálsamo labial|balsamo labial|gloss/, M(10,3,3)],
    [/pestanina|mascara de pestanas|delineador|corrector|cejas/, M(14,3,3)],
    [/paleta|sombras|rubor|iluminador|polvo compacto|bronceador/, M(2,10,13)],
    [/brocha|pincel|esponja/, M(18,4,3)],
    [/pestanas postizas|pestanas/, M(2,6,12)]
  ];
  for(const [re,m] of reglas){ if(re.test(txt)) return m; }
  if(vol) return frasco(vol);
  if(/minoxidil|serum|aceite|tonico|gotero|locion|esencia/.test(t)) return M(15,6,6);
  if(/shampoo|champu|acondicionador|tratamiento|mascarilla|crema|gel|jabon|keratina|oxigenta|peroxido|revelador/.test(t)) return M(18,8,8);
  if(/base|maquillaje/.test(t)) return M(13,5,4);
  return M(10,10,15);
}

// Ventana para elegir qué productos van al Excel
function exportarExcelVTEX(){
  if(!products.length){ showToast('Primero espera a que carguen los productos','error'); return; }
  let ov=g('vtex-sel'); if(ov) ov.remove();
  const cats=[...new Set(products.map(p=>p.cat).filter(Boolean))].sort();
  ov=document.createElement('div'); ov.id='vtex-sel';
  ov.style.cssText='position:fixed;inset:0;background:rgba(26,26,26,.45);backdrop-filter:blur(4px);z-index:800;display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML=`<div style="background:#fff;border-radius:20px;width:100%;max-width:640px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)">
    <div style="padding:20px 22px 12px;border-bottom:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:17px">📦 Elige los productos</b><button onclick="g('vtex-sel').remove()" style="border:none;background:#f3efed;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:18px">×</button></div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        <input id="vs-buscar" placeholder="🔍 Buscar..." oninput="vtexSelFiltrar()" style="flex:1;min-width:160px;padding:9px 12px;border:1px solid var(--border);border-radius:30px;font-size:13px">
        <select id="vs-cat" onchange="vtexSelFiltrar()" style="padding:9px;border:1px solid var(--border);border-radius:10px;font-size:13px"><option value="">Todas las categorías</option>${cats.map(c=>`<option>${escHtml(c)}</option>`).join('')}</select>
      </div>
      <div style="display:flex;gap:14px;margin-top:10px;font-size:12.5px;align-items:center;flex-wrap:wrap">
        <a href="#" onclick="vtexSelTodos(true);return false" style="color:var(--primary)">Marcar los visibles</a>
        <a href="#" onclick="vtexSelTodos(false);return false" style="color:var(--gray)">Desmarcar todos</a>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="vs-constock" onchange="vtexSelFiltrar()"> Solo con stock</label>
      </div>
    </div>
    <div id="vs-lista" style="overflow-y:auto;padding:6px 14px;flex:1"></div>
    <div id="vs-pie" style="padding:14px 22px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <span style="display:flex;flex-direction:column;gap:4px"><span id="vs-cuenta" style="font-size:13px;color:var(--gray)">0 seleccionados</span>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="vs-ia" checked style="accent-color:var(--primary)"> ✨ Descripción SEO y atributos con IA</label></span>
      <span style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="a-btn" id="vs-descargar" onclick="vtexSelDescargar()" style="border-radius:30px">🟪 Excel Addi (VTEX)</button>
        <button class="a-btn" id="vs-luego" onclick="g('vs-plantilla').click()" style="border-radius:30px;background:#e8612c" title="Sube la plantilla que descargaste de Luegopago y el panel la llena">🟧 Plantilla Luegopago</button>
        <input type="file" id="vs-plantilla" accept=".xlsx" style="display:none" onchange="luegoCargarPlantilla(this)">
        <button class="a-btn" id="vs-ml" onclick="g('vs-plantilla-ml').click()" style="border-radius:30px;background:#f5c400;color:#1a1a1a" title="Sube la planilla que descargaste en Mercado Libre y el panel la llena">🟡 Planilla Mercado Libre</button>
        <input type="file" id="vs-plantilla-ml" accept=".xlsx" style="display:none" onchange="mlCargarPlantilla(this)">
      </span>
    </div></div>`;
  ov.addEventListener('click',e=>{ if(e.target===ov) ov.remove(); });
  document.body.appendChild(ov);
  window._vtexSel=new Set();
  const lista=g('vs-lista');
  lista.innerHTML=products.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(p=>{
    const foto=(p.imgs&&p.imgs[0])||p.img||'';
    const ok=/^https?:/i.test(foto);
    return `<label class="vs-item" data-id="${p.id}" data-cat="${escHtml(p.cat||'')}" data-stock="${typeof p.cantidad==='number'?p.cantidad:''}" data-txt="${escHtml((p.name+' '+(p.brand||'')+' '+(p.sku||'')).toLowerCase())}" style="display:flex;align-items:center;gap:12px;padding:9px 8px;border-bottom:1px solid #f3efed;cursor:pointer">
      <input type="checkbox" onchange="vtexSelMarcar(${p.id},this.checked)" style="width:18px;height:18px;flex-shrink:0;accent-color:var(--primary)">
      <span style="width:40px;height:40px;border-radius:8px;background:#f7f3f1 center/cover no-repeat;${ok?`background-image:url('${miniatura(foto,100).replace(/'/g,'%27')}')`:''};flex-shrink:0"></span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:13.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(p.name)}</span>
        <span style="font-size:11.5px;color:var(--gray)">${escHtml(p.cat||'')}${p.brand?' · '+escHtml(p.brand):''}${p.tamanos&&p.tamanos.length?' · '+p.tamanos.length+' tamaños':''}${ok?'':' · ⚠️ sin foto con link'}</span></span>
      <span style="font-size:13px;font-weight:600;white-space:nowrap">${fmt(p.price)}</span></label>`;
  }).join('');
  vtexSelContar();
}
function vtexSelMarcar(id,on){ if(on) window._vtexSel.add(id); else window._vtexSel.delete(id); vtexSelContar(); }
function vtexSelContar(){ const n=window._vtexSel?window._vtexSel.size:0; const c=g('vs-cuenta'); if(c) c.textContent=n+' seleccionado'+(n===1?'':'s'); ['vs-descargar','vs-luego','vs-ml'].forEach(id=>{ const b=g(id); if(b) b.disabled=!n; }); }
function vtexSelFiltrar(){
  const q=(g('vs-buscar').value||'').trim().toLowerCase(), cat=g('vs-cat').value, st=g('vs-constock').checked;
  document.querySelectorAll('#vs-lista .vs-item').forEach(el=>{
    const ver=(!q||el.dataset.txt.includes(q))&&(!cat||el.dataset.cat===cat)&&(!st||Number(el.dataset.stock)>0);
    el.style.display=ver?'flex':'none';
  });
}
function vtexSelTodos(on){
  document.querySelectorAll('#vs-lista .vs-item').forEach(el=>{
    if(on&&el.style.display==='none') return;
    const cb=el.querySelector('input'); cb.checked=on; const id=Number(el.dataset.id);
    if(on) window._vtexSel.add(id); else window._vtexSel.delete(id);
  });
  vtexSelContar();
}
function vtexSelDescargar(){
  const lista=products.filter(p=>window._vtexSel.has(p.id));
  if(!lista.length) return;
  const btn=g('vs-descargar'); if(btn){ btn.disabled=true; btn.textContent='Preparando…'; }
  generarExcelVTEX(lista,{ia:!!(g('vs-ia')&&g('vs-ia').checked)}).then(ok=>{
    if(ok&&g('vtex-sel')) g('vtex-sel').remove();
    else if(btn){ btn.disabled=false; btn.textContent='🟪 Excel Addi (VTEX)'; }
  });
}

// ══ PLANTILLA LUEGOPAGO ══
// Subes la plantilla que generas en Luegopago (una pestaña por categoría) y el panel la llena con tus productos.
// Se escribe directo dentro del archivo original (JSZip): listas desplegables, formatos y pestañas quedan idénticos.
let _jszipLib=null;
function cargarJSZip(){
  if(window.JSZip) return Promise.resolve();
  if(_jszipLib) return _jszipLib;
  _jszipLib=new Promise((ok,mal)=>{ const sc=document.createElement('script');
    sc.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    sc.onload=()=>ok(); sc.onerror=()=>{ _jszipLib=null; mal(new Error('jszip')); }; document.head.appendChild(sc); });
  return _jszipLib;
}
const _normL=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const _NSX='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const _xmlDoc=t=>new DOMParser().parseFromString(String(t||'').replace(/^\uFEFF/,''),'application/xml');
const _hijosX=(el,n)=>Array.from(el.childNodes).filter(x=>x.nodeType===1&&x.localName===n);
function _colNum(l){ let n=0; for(const ch of l) n=n*26+ch.charCodeAt(0)-64; return n; }
function _colLetra(n){ let s=''; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); } return s; }
function _fechaLocal(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
// Texto de una celda del XML (texto compartido, texto en línea o número)
function _leerCeldaX(c,compartidos){
  if(!c) return '';
  const t=c.getAttribute('t'), v=_hijosX(c,'v')[0];
  if(t==='s') return v?(compartidos[Number(v.textContent)]||''):'';
  if(t==='inlineStr'){ const is=_hijosX(c,'is')[0]; return is?Array.from(is.getElementsByTagNameNS(_NSX,'t')).map(x=>x.textContent).join(''):''; }
  return v?v.textContent:'';
}
function _filaX(hoja,n,crear){
  const sd=hoja.doc.getElementsByTagNameNS(_NSX,'sheetData')[0];
  let antes=null;
  for(const r of _hijosX(sd,'row')){ const rn=Number(r.getAttribute('r')); if(rn===n) return r; if(rn>n){ antes=r; break; } }
  if(!crear) return null;
  const nueva=hoja.doc.createElementNS(_NSX,'row'); nueva.setAttribute('r',String(n)); sd.insertBefore(nueva,antes); return nueva;
}
function _celdaX(hoja,fila,col,crear){
  const r=_filaX(hoja,fila,crear); if(!r) return null;
  let antes=null;
  for(const c of _hijosX(r,'c')){ const m=/^([A-Z]+)/.exec(c.getAttribute('r')||''); const cn=m?_colNum(m[1]):0;
    if(cn===col) return c; if(cn>col){ antes=c; break; } }
  if(!crear) return null;
  const c=hoja.doc.createElementNS(_NSX,'c'); c.setAttribute('r',_colLetra(col)+fila);
  if(hoja.estiloCol[col]) c.setAttribute('s',hoja.estiloCol[col]);
  r.insertBefore(c,antes); return c;
}
// Opciones de la lista desplegable que tiene una celda (ej. la bodega o "A cargo de luegopago")
function _opcionesLista(hoja,col,fila){
  for(const dv of Array.from(hoja.doc.getElementsByTagNameNS(_NSX,'dataValidation'))){
    if(dv.getAttribute('type')!=='list') continue;
    const dentro=(dv.getAttribute('sqref')||'').split(/\s+/).some(rg=>{
      const m=/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(rg); if(!m) return false;
      const c1=_colNum(m[1]), f1=Number(m[2]), c2=m[3]?_colNum(m[3]):c1, f2=m[4]?Number(m[4]):f1;
      return col>=c1&&col<=c2&&fila>=f1&&fila<=f2; });
    if(!dentro) continue;
    const f=(dv.getElementsByTagNameNS(_NSX,'formula1')[0]||{}).textContent||'';
    if(/^".*"$/.test(f)) return f.slice(1,-1).split(',');
  }
  return [];
}
async function luegoCargarPlantilla(input){
  const file=input.files&&input.files[0]; input.value='';
  if(!file) return;
  const lista=products.filter(p=>window._vtexSel.has(p.id));
  if(!lista.length) return;
  showToast('Leyendo la plantilla…','success');
  try{ await cargarJSZip(); }catch(e){ showToast('No se pudo cargar el lector de Excel. Revisa tu conexión.','error'); return; }
  try{
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const leer=async ruta=>{ const f=zip.file(ruta); return f?f.async('string'):null; };
    const rels=_xmlDoc(await leer('xl/_rels/workbook.xml.rels'));
    const ruta={}; let rutaSst='';
    Array.from(rels.getElementsByTagName('Relationship')).forEach(r=>{
      const t=r.getAttribute('Target')||''; const completa=t.charAt(0)==='/'?t.slice(1):'xl/'+t;
      ruta[r.getAttribute('Id')]=completa; if(/sharedStrings$/.test(r.getAttribute('Type')||'')) rutaSst=completa; });
    const sstTxt=rutaSst?await leer(rutaSst):null;
    const sst=sstTxt?_xmlDoc(sstTxt):null;
    const compartidos=sst?_hijosX(sst.documentElement,'si').map(si=>Array.from(si.getElementsByTagNameNS(_NSX,'t')).map(x=>x.textContent).join('')):[];
    const wbx=_xmlDoc(await leer('xl/workbook.xml'));
    const hojas={}, pestanas=[];
    for(const sh of Array.from(wbx.getElementsByTagNameNS(_NSX,'sheet'))){
      const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');
      const rutaHoja=ruta[rid]; const txt=rutaHoja&&await leer(rutaHoja); if(!txt) continue;
      const hoja={nombre:sh.getAttribute('name'),ruta:rutaHoja,doc:_xmlDoc(txt),estiloCol:{},col:{}};
      Array.from(hoja.doc.getElementsByTagNameNS(_NSX,'col')).forEach(c=>{ const st=c.getAttribute('style');
        if(st&&st!=='0') for(let i=Number(c.getAttribute('min'));i<=Number(c.getAttribute('max'))&&i<400;i++) hoja.estiloCol[i]=st; });
      const f3=_filaX(hoja,3,false);
      if(f3) _hijosX(f3,'c').forEach(c=>{ const m=/^([A-Z]+)/.exec(c.getAttribute('r')||''); const k=_normL(_leerCeldaX(c,compartidos)); if(m&&k&&!hoja.col[k]) hoja.col[k]=_colNum(m[1]); });
      if(hoja.col.titulodelproducto===1){ hojas[hoja.nombre]=hoja; pestanas.push(hoja.nombre); }
    }
    if(!pestanas.length){ showToast('Esa plantilla no tiene pestañas de productos (no encontré "Titulo del producto").','error'); return; }
    window._luego={zip,sst,rutaSst,compartidos,hojas,pestanas,lista,nombreArchivo:file.name};
  }catch(e){ console.warn(e); showToast('No pude abrir ese archivo. Debe ser la plantilla .xlsx de Luegopago.','error'); return; }
  luegoMostrarPaso2();
}
// Propone la pestaña (categoría de Luegopago) según el nombre del producto
// Luegopago pide cada palabra del título con mayúscula inicial ("Lámpara De Uñas Con Timer").
// Se respeta lo que ya está en mayúsculas (UV/LED, USB, 96W) y las letras sueltas y/e/o/u.
function luegoTitulo(t){
  return String(t||'').replace(/\s+/g,' ').trim().split(' ').map(w=>{
    if(w.length===1&&/^[yeou]$/i.test(w)) return w.toLowerCase();
    if(/^(ml|mg|g|gr|kg|cm|mm|oz|lb|l)[).,]*$/i.test(w)) return w.toLowerCase(); // unidades: 60 ml, 30 g
    const i=w.search(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/); if(i!==0) return w;
    return w.charAt(0).toUpperCase()+w.slice(1);
  }).join(' ');
}
// true si el producto NO encontró una pestaña que le corresponda (quedaría en "Otros" o en la primera)
function luegoSinCategoria(p,pestanas){ return luegoSugerirPestana(p,pestanas,true)===null; }
function luegoSugerirPestana(p,pestanas,soloCoincidencia){
  const pals=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&['para','del','las','los','con','otros','otras'].indexOf(w)===-1);
  const nombre=pals(p.name), resto=pals([p.cat,p.subcat].join(' '));
  // Dos palabras "coinciden" si comparten casi todo el comienzo (rizador ≈ rizadores, máquina ≈ máquinas)
  const igual=(a,b)=>{ let k=0; while(k<a.length&&k<b.length&&a[k]===b[k]) k++; return k>=Math.max(5,Math.min(a.length,b.length)-2)||(a===b); };
  let mejor=null, puntos=0;
  pestanas.forEach(t=>{
    const ws=pals(t); if(!ws.length) return;
    if(!nombre.some(x=>igual(x,ws[0]))) return; // la palabra principal de la categoría debe estar en el nombre del producto
    let pts=ws[0].length*2;
    ws.slice(1).forEach(w=>{ if(nombre.some(x=>igual(x,w))) pts+=w.length; else if(resto.some(x=>igual(x,w))) pts+=Math.ceil(w.length/2); });
    if(pts>puntos){ puntos=pts; mejor=t; }
  });
  if(soloCoincidencia) return mejor;
  return mejor||pestanas.find(t=>/^otro/i.test(t))||pestanas[0];
}
function luegoMostrarPaso2(){
  const L=window._luego; if(!L) return;
  const sel='padding:8px;border:1px solid var(--border);border-radius:10px;font-size:13px;max-width:100%';
  g('vs-lista').innerHTML=`
    <div style="padding:10px 6px 4px;font-size:13px;color:var(--gray)">Plantilla: <b style="color:var(--black)">${escHtml(L.nombreArchivo)}</b> · ${L.pestanas.length} categorías</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;padding:8px 6px 12px;border-bottom:1px solid #f3efed">
      <label style="font-size:12px;color:var(--gray)">Publicar<br><select id="lp-publicar" style="${sel}"><option>marketplace</option><option>tienda virtual</option><option>todos</option></select></label>
      <label style="font-size:12px;color:var(--gray)">Envío incluido<br><select id="lp-envio" style="${sel}"><option>No</option><option>Si</option></select></label>
      <label style="font-size:12px;color:var(--gray)">Ajustar precio (%)<br><input id="lp-pct" type="number" value="0" step="1" style="${sel};width:90px" title="Ej: 25 sube los precios 25% para cubrir la comisión"></label>
    </div>
    <div style="font-size:12px;color:var(--gray);padding:10px 6px 4px">Revisa la categoría de Luegopago de cada producto:</div>
    ${L.lista.map(p=>{ const sug=luegoSugerirPestana(p,L.pestanas), sin=luegoSinCategoria(p,L.pestanas);
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid #f3efed;flex-wrap:wrap">
        <span style="flex:1;min-width:180px;font-size:13px">${escHtml(luegoTitulo(p.name))}${sin?`<span style="display:block;font-size:11.5px;color:#b7791f;margin-top:2px">⚠️ Tu plantilla no tiene una categoría para este producto y Luegopago puede rechazarlo. Descarga en Luegopago una plantilla que incluya su categoría (ej. "Lámpara de Uñas") y vuelve a llenarla.</span>`:''}</span>
        <select class="lp-pest" data-id="${p.id}" style="${sel}">${L.pestanas.map(t=>`<option ${t===sug?'selected':''}>${escHtml(t)}</option>`).join('')}</select></div>`; }).join('')}`;
  g('vs-pie').innerHTML=`
    <a href="#" onclick="exportarExcelVTEX();return false" style="font-size:13px;color:var(--gray)">← Volver</a>
    <span style="display:flex;align-items:center;gap:10px">
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="lp-ia" checked style="accent-color:var(--primary)"> ✨ Descripción llamativa y SEO (IA)</label>
      <button class="a-btn" id="lp-ir" onclick="luegoLlenar()" style="border-radius:30px;background:#e8612c">📥 Llenar y descargar</button></span>`;
}
async function luegoLlenar(){
  const L=window._luego; if(!L) return;
  const btn=g('lp-ir'); if(btn){ btn.disabled=true; btn.textContent='Llenando…'; }
  try{
  const publicar=g('lp-publicar').value, envioInc=g('lp-envio').value, pct=Number(g('lp-pct').value)||0;
  const pestanaDe={}; document.querySelectorAll('.lp-pest').forEach(s=>pestanaDe[s.dataset.id]=s.value);
  let ia={mapa:{},fallos:0};
  if(g('lp-ia')&&g('lp-ia').checked) ia=await atributosConIA(L.lista);
  const precioFinal=v=>{ const n=Number(v)||0; return pct?Math.round(n*(1+pct/100)/100)*100:n; };
  // Textos compartidos del archivo (así lo guarda Excel)
  const idxTxt={}; L.compartidos.forEach((t,i)=>{ if(!(t in idxTxt)) idxTxt[t]=i; });
  const sstRaiz=L.sst&&L.sst.documentElement;
  const textoId=t=>{ if(t in idxTxt) return idxTxt[t];
    const si=L.sst.createElementNS(_NSX,'si'), te=L.sst.createElementNS(_NSX,'t');
    te.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); te.textContent=t; si.appendChild(te); sstRaiz.appendChild(si);
    L.compartidos.push(t); return (idxTxt[t]=L.compartidos.length-1); };
  const escribir=(hoja,fila,col,val)=>{
    if(!col||val===''||val==null) return;
    const c=_celdaX(hoja,fila,col,true);
    while(c.firstChild) c.removeChild(c.firstChild);
    c.removeAttribute('t');
    if(typeof val==='number'){ const v=hoja.doc.createElementNS(_NSX,'v'); v.textContent=String(val); c.appendChild(v); return; }
    if(sstRaiz){ c.setAttribute('t','s'); const v=hoja.doc.createElementNS(_NSX,'v'); v.textContent=String(textoId(String(val))); c.appendChild(v); }
    else { c.setAttribute('t','inlineStr'); const is=hoja.doc.createElementNS(_NSX,'is'), te=hoja.doc.createElementNS(_NSX,'t');
      te.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); te.textContent=String(val); is.appendChild(te); c.appendChild(is); }
  };
  let filasEscritas=0; const tocadas=new Set();
  const porHoja={}; L.lista.forEach(p=>{ (porHoja[pestanaDe[p.id]]=porHoja[pestanaDe[p.id]]||[]).push(p); });
  for(const nombreHoja in porHoja){
    const hoja=L.hojas[nombreHoja]; if(!hoja) continue;
    // Columnas por título (fila 3), así funciona aunque cada pestaña tenga columnas distintas
    const C=(...claves)=>{ for(const k of claves){ if(hoja.col[k]) return hoja.col[k]; } return 0; };
    const cTit=C('titulodelproducto'), cTipo=C('tipodeproducto'), cSku=C('sku'), cImg=C('imagenesurlsseparadasporcomas','imagenes'),
      cCant=C('cantidad'), cPrecio=C('precio'), cDesc=C('descripcion'), cUGar=C('unidaddegarantia'), cDGar=C('duraciondegarantia'),
      cEnc=C('encargadodelenvio'), cEnvInc=C('envioincluido'), cUbic=C('ubicacionderecogidabodega'), cPub=C('publicar'),
      cPeso=C('pesokg'), cAlto=C('altocm'), cAncho=C('anchocm'), cLargo=C('largocm');
    if(!cTit) continue;
    const ops=(col,def)=>col?_opcionesLista(hoja,col,5):[];
    const elegir=(col,re,def)=>{ const o=ops(col); return o.find(x=>re.test(x))||def; };
    const encargado=elegir(cEnc,/luegopago/i,'A cargo de luegopago');
    const bodega=ops(cUbic)[0]||'';
    const tipo=elegir(cTipo,/^simple$/i,'simple'), unidadGar=elegir(cUGar,/d[ií]as/i,'Días');
    const envioTxt=elegir(cEnvInc,new RegExp('^'+(envioInc==='Si'?'s[ií]':'no')+'$','i'),envioInc);
    const pubTxt=elegir(cPub,new RegExp('^'+publicar+'$','i'),publicar);
    let fila=5; while(_leerCeldaX(_celdaX(hoja,fila,cTit,false),L.compartidos)) fila++;
    porHoja[nombreHoja].forEach(p=>{
      const at=ia.mapa[String(p.id)]||{};
      const fotos=((p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[])).filter(u=>/^https?:\/\//i.test(u));
      const refBase=String(p.sku||'').trim()||('ART-'+p.id);
      const desc=at.descripcion||_txtPlano(p.desc);
      const variantes=(p.tamanos&&p.tamanos.length)?p.tamanos.map(t=>({nom:t.t,sufNom:' - '+t.t,sufRef:'-'+_slugRef(t.t),precio:t.p})):[{nom:'',sufNom:'',sufRef:'',precio:p.price}];
      variantes.forEach(v=>{
        const m=estimarMedidas(p,v.nom);
        const w=(c,val)=>escribir(hoja,fila,c,val);
        w(cTit,luegoTitulo(p.name+v.sufNom)); w(cTipo,tipo); w(cSku,refBase+v.sufRef); w(cImg,fotos.join(','));
        w(cCant,typeof p.cantidad==='number'?Math.max(0,p.cantidad):0); w(cPrecio,precioFinal(v.precio));
        w(cDesc,desc); w(cUGar,unidadGar); w(cDGar,3); w(cEnc,encargado); w(cEnvInc,envioTxt); w(cUbic,bodega);
        w(cPub,pubTxt); w(cPeso,PESO_VTEX_KG); w(cAlto,m.alto); w(cAncho,m.ancho); w(cLargo,m.largo);
        fila++; filasEscritas++;
      });
    });
    tocadas.add(hoja);
  }
  // Solo se reescriben las pestañas tocadas y los textos; todo lo demás queda igual que la plantilla
  const ser=d=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'+new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/,'');
  tocadas.forEach(h=>L.zip.file(h.ruta,ser(h.doc)));
  if(sstRaiz){ const n=L.compartidos.length; sstRaiz.setAttribute('uniqueCount',String(n));
    if(sstRaiz.hasAttribute('count')) sstRaiz.setAttribute('count',String(Math.max(Number(sstRaiz.getAttribute('count'))||0,n)+filasEscritas*12));
    L.zip.file(L.rutaSst,ser(L.sst)); }
  const blob=await L.zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='luegopago-lleno-'+_fechaLocal()+'.xlsx';
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500);
  showToast('Plantilla de Luegopago lista ✓ ('+filasEscritas+' filas'+(ia.fallos?', '+ia.fallos+' sin texto de IA':'')+')','success');
  window._luego=null;
  if(g('vtex-sel')) g('vtex-sel').remove();
  }catch(e){ console.warn(e); showToast('No se pudo llenar la plantilla: '+(e&&e.message||e),'error'); if(btn){ btn.disabled=false; btn.textContent='📥 Llenar y descargar'; } }
}

// ══ PLANTILLA MERCADO LIBRE ══
// Subes la planilla que descargas en Mercado Libre ("Publicar por planilla", una pestaña por categoría)
// y el panel la llena con tus productos. Se escribe dentro del archivo original: listas, colores y fórmulas quedan iguales.
const ML_NO_LLENAR=['codigodecatalogoml','cantidaddecaracteres','cargoporvender','comisionporofrecercuotas','buyboxformula','hiddenpictures'];
const ML_BASE=['condicion','codigouniversaldeproducto','fotos','sku','stock','formatodeventa','cantidaddepaquetes','descripcion','anchocm','altocm','profundidadcm',
  'cuotas','formadeenvio','costodeenvio','retiroenpersona','tipodegarantia','tiempodegarantia','unidaddetiempodegarantia','marca','modelo','linea'];
function _mlEsBase(k){ return k.startsWith('titulo')||k.startsWith('precio')||k.startsWith('pesofisico')||ML_BASE.includes(k)||ML_NO_LLENAR.includes(k); }
const _mlRelleno=/^(seleccionar|escribe o elige un valor)$/i;
async function mlCargarPlantilla(input){
  const file=input.files&&input.files[0]; input.value='';
  if(!file) return;
  const lista=products.filter(p=>window._vtexSel.has(p.id));
  if(!lista.length) return;
  showToast('Leyendo la planilla de Mercado Libre…','success');
  try{ await cargarJSZip(); }catch(e){ showToast('No se pudo cargar el lector de Excel. Revisa tu conexión.','error'); return; }
  try{
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const leer=async ruta=>{ const f=zip.file(ruta); return f?f.async('string'):null; };
    const rels=_xmlDoc(await leer('xl/_rels/workbook.xml.rels'));
    const ruta={}; let rutaSst='';
    Array.from(rels.getElementsByTagName('Relationship')).forEach(r=>{
      const t=r.getAttribute('Target')||''; const completa=t.charAt(0)==='/'?t.slice(1):'xl/'+t;
      ruta[r.getAttribute('Id')]=completa; if(/sharedStrings$/.test(r.getAttribute('Type')||'')) rutaSst=completa; });
    const sstTxt=rutaSst?await leer(rutaSst):null;
    const sst=sstTxt?_xmlDoc(sstTxt):null;
    const compartidos=sst?_hijosX(sst.documentElement,'si').map(si=>Array.from(si.getElementsByTagNameNS(_NSX,'t')).map(x=>x.textContent).join('')):[];
    const wbx=_xmlDoc(await leer('xl/workbook.xml'));
    const todas={};
    for(const sh of Array.from(wbx.getElementsByTagNameNS(_NSX,'sheet'))){
      const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');
      const rutaHoja=ruta[rid]; const txt=rutaHoja&&await leer(rutaHoja); if(!txt) continue;
      const hoja={nombre:sh.getAttribute('name'),ruta:rutaHoja,doc:_xmlDoc(txt),estiloCol:{},col:{}};
      Array.from(hoja.doc.getElementsByTagNameNS(_NSX,'col')).forEach(c=>{ const st=c.getAttribute('style');
        if(st&&st!=='0') for(let i=Number(c.getAttribute('min'));i<=Number(c.getAttribute('max'))&&i<400;i++) hoja.estiloCol[i]=st; });
      todas[hoja.nombre]=hoja;
    }
    const txtCelda=(hoja,f,c)=>String(_leerCeldaX(_celdaX(hoja,f,c,false),compartidos)||'').trim();
    // Opciones de las listas: Mercado Libre las guarda en la pestaña oculta "extra info"
    const opcionesDe=(hoja,col)=>{
      for(const dv of Array.from(hoja.doc.getElementsByTagNameNS(_NSX,'dataValidation'))){
        if(dv.getAttribute('type')!=='list') continue;
        const dentro=(dv.getAttribute('sqref')||'').split(/\s+/).some(rg=>{ const m=/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(rg); if(!m) return false;
          const c1=_colNum(m[1]), f1=Number(m[2]), c2=m[3]?_colNum(m[3]):c1, f2=m[4]?Number(m[4]):f1; return col>=c1&&col<=c2&&8>=f1&&8<=f2; });
        if(!dentro) continue;
        const f=((dv.getElementsByTagNameNS(_NSX,'formula1')[0]||{}).textContent||'').trim();
        if(/^".*"$/.test(f)) return f.slice(1,-1).split(',');
        const m=/^'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(f); if(!m||!todas[m[1]]) return [];
        const out=[]; for(let r=Number(m[3]);r<=Number(m[5]);r++) for(let c=_colNum(m[2]);c<=_colNum(m[4]);c++){ const v=txtCelda(todas[m[1]],r,c); if(v) out.push(v); }
        return out;
      }
      return null;
    };
    const hojas={}, pestanas=[];
    Object.values(todas).forEach(hoja=>{
      if(/^(ayuda|extra info)$/i.test(hoja.nombre)) return;
      const f3=_filaX(hoja,3,false); if(!f3) return;
      const cols=[];
      _hijosX(f3,'c').forEach(c=>{ const m=/^([A-Z]+)/.exec(c.getAttribute('r')||''); if(!m) return;
        const titulo=String(_leerCeldaX(c,compartidos)||'').replace(/\s+/g,' ').trim(); if(!titulo) return;
        const col=_colNum(m[1]), clave=_normL(titulo), ops=opcionesDe(hoja,col);
        cols.push({col,titulo,clave,ob:/obligatorio/i.test(txtCelda(hoja,4,col)),lista:!!ops,libre:!!ops&&ops.some(o=>/escribe o elige/i.test(o)),ops:(ops||[]).filter(o=>!_mlRelleno.test(o))});
      });
      if(!cols.some(c=>c.clave.startsWith('titulo'))) return;
      hoja.cols=cols; hoja.categoria=txtCelda(hoja,1,1)||hoja.nombre;
      hojas[hoja.nombre]=hoja; pestanas.push(hoja.nombre);
    });
    if(!pestanas.length){ showToast('Esa no parece una planilla de Mercado Libre (no encontré la columna "Título").','error'); return; }
    window._ml={zip,sst,rutaSst,compartidos,hojas,pestanas,lista,nombreArchivo:file.name};
  }catch(e){ console.warn(e); showToast('No pude abrir ese archivo. Debe ser la planilla .xlsx que descargas en Mercado Libre.','error'); return; }
  mlMostrarPaso2();
}
function mlMostrarPaso2(){
  const L=window._ml; if(!L) return;
  const sel='padding:8px;border:1px solid var(--border);border-radius:10px;font-size:13px;max-width:100%';
  const h0=L.hojas[L.pestanas[0]], opsDe=k=>((h0.cols.find(c=>c.clave===k)||{}).ops||[]);
  const opt=(arr,pref)=>arr.map(o=>`<option ${pref&&pref.test(o)?'selected':''}>${escHtml(o)}</option>`).join('');
  g('vs-lista').innerHTML=`
    <div style="padding:10px 6px 4px;font-size:13px;color:var(--gray)">Planilla: <b style="color:var(--black)">${escHtml(L.nombreArchivo)}</b> · ${L.pestanas.length} categorías</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;padding:8px 6px 12px;border-bottom:1px solid #f3efed">
      <label style="font-size:12px;color:var(--gray)">Cuotas<br><select id="ml-cuotas" style="${sel}">${opt(opsDe('cuotas'),/^cuotas$/i)}</select></label>
      <label style="font-size:12px;color:var(--gray)">Costo de envío<br><select id="ml-envio" style="${sel}">${opt(opsDe('costodeenvio'),/comprador/i)}</select></label>
      <label style="font-size:12px;color:var(--gray)">Retiro en persona<br><select id="ml-retiro" style="${sel}">${opt(opsDe('retiroenpersona'),/no acepto/i)}</select></label>
      <label style="font-size:12px;color:var(--gray)">Garantía<br><select id="ml-garantia" style="${sel}">${opt(opsDe('tipodegarantia'),/vendedor/i)}</select></label>
      <label style="font-size:12px;color:var(--gray)">Meses de garantía<br><input id="ml-meses" type="number" value="3" min="0" style="${sel};width:80px"></label>
      <label style="font-size:12px;color:var(--gray)">Ajustar precio (%)<br><input id="ml-pct" type="number" value="0" step="1" style="${sel};width:90px" title="Ej: 20 sube los precios 20% para cubrir la comisión"></label>
    </div>
    <div style="font-size:12px;color:var(--gray);padding:10px 6px 4px">Revisa la categoría de Mercado Libre de cada producto:</div>
    ${L.lista.map(p=>{ const sug=luegoSugerirPestana(p,L.pestanas);
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid #f3efed;flex-wrap:wrap">
        <span style="flex:1;min-width:180px;font-size:13px">${escHtml(p.name)}</span>
        <select class="ml-pest" data-id="${p.id}" style="${sel}">${L.pestanas.map(t=>`<option value="${escHtml(t)}" ${t===sug?'selected':''}>${escHtml(t)} · ${escHtml(L.hojas[t].categoria.split(' > ').slice(-2).join(' › '))}</option>`).join('')}</select></div>`; }).join('')}
    <div style="font-size:11.5px;color:var(--gray);padding:10px 6px">Las fotos se ponen con el link de tu tienda (1200×1200, fondo blanco). Si Mercado Libre marca error en "Fotos", súbelas a su Gestor de fotos y pega esos links.</div>`;
  g('vs-pie').innerHTML=`
    <a href="#" onclick="exportarExcelVTEX();return false" style="font-size:13px;color:var(--gray)">← Volver</a>
    <span style="display:flex;align-items:center;gap:10px">
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" id="ml-ia" checked style="accent-color:var(--primary)"> ✨ Título, descripción y características con IA</label>
      <button class="a-btn" id="ml-ir" onclick="mlLlenar()" style="border-radius:30px;background:#f5c400;color:#1a1a1a">📥 Llenar y descargar</button></span>`;
}
// La IA llena título (60 letras), modelo, línea y las características que pide cada categoría
async function mlAtributosIA(lista,pestanaDe){
  const L=window._ml, mapa={}; let hechos=0;
  const lotes=[]; for(let i=0;i<lista.length;i+=6) lotes.push(lista.slice(i,i+6));
  for(const lote of lotes){
    try{
      const r=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modo:'ml_atributos',
        productos:lote.map(p=>{ const h=L.hojas[pestanaDe[p.id]];
          return {id:String(p.id),nombre:p.name,marca:p.brand||'',categoria:h.categoria,texto:(_txtPlano(p.desc)+' '+_txtPlano(p.ficha||'')).trim(),
            columnas:h.cols.filter(c=>!_mlEsBase(c.clave)).map(c=>({t:c.titulo,ob:c.ob,libre:c.libre||!c.lista,o:c.ops}))}; })})});
      const d=await r.json(); (d.productos||[]).forEach(a=>{ mapa[String(a.id)]=a; });
    }catch(e){}
    hechos+=lote.length; showToast('✨ Llenando características con IA… '+hechos+'/'+lista.length,'success');
  }
  return mapa;
}
function _mlPeso(p,m){ const t=[p.name,p.cat,p.subcat].join(' ').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  if(/secador|plancha|alisador|rizador|maquina|patillera|afeitadora|depiladora|cepillo (secador|electrico|alisador)|esterilizador|lampara/.test(t)) return 1;
  const v=m.alto*m.ancho*m.largo; return v<=400?0.2:v<=900?0.35:v<=2000?0.6:1; }
function _mlTitulo(t){ t=luegoTitulo(String(t||'').replace(/\s+/g,' ').trim()); if(t.length<=60) return t; const c=t.slice(0,60); return c.slice(0,Math.max(c.lastIndexOf(' '),40)).trim(); }
async function mlLlenar(){
  const L=window._ml; if(!L) return;
  const btn=g('ml-ir'); if(btn){ btn.disabled=true; btn.textContent='Llenando…'; }
  try{
  const cuotas=g('ml-cuotas').value, costoEnv=g('ml-envio').value, retiro=g('ml-retiro').value, garTipo=g('ml-garantia').value,
    meses=Number(g('ml-meses').value)||0, pct=Number(g('ml-pct').value)||0;
  const pestanaDe={}; document.querySelectorAll('.ml-pest').forEach(s=>pestanaDe[s.dataset.id]=s.value);
  let ia={mapa:{}}, iaMl={};
  if(g('ml-ia')&&g('ml-ia').checked){ ia=await atributosConIA(L.lista); iaMl=await mlAtributosIA(L.lista,pestanaDe); }
  const precioFinal=v=>{ const n=Number(v)||0; return pct?Math.round(n*(1+pct/100)/100)*100:n; };
  const idxTxt={}; L.compartidos.forEach((t,i)=>{ if(!(t in idxTxt)) idxTxt[t]=i; });
  const sstRaiz=L.sst&&L.sst.documentElement;
  const textoId=t=>{ if(t in idxTxt) return idxTxt[t];
    const si=L.sst.createElementNS(_NSX,'si'), te=L.sst.createElementNS(_NSX,'t');
    te.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); te.textContent=t; si.appendChild(te); sstRaiz.appendChild(si);
    L.compartidos.push(t); return (idxTxt[t]=L.compartidos.length-1); };
  const escribir=(hoja,fila,col,val)=>{
    if(!col||val===''||val==null) return;
    const c=_celdaX(hoja,fila,col,true);
    while(c.firstChild) c.removeChild(c.firstChild);
    c.removeAttribute('t');
    if(typeof val==='number'){ const v=hoja.doc.createElementNS(_NSX,'v'); v.textContent=String(val); c.appendChild(v); return; }
    if(sstRaiz){ c.setAttribute('t','s'); const v=hoja.doc.createElementNS(_NSX,'v'); v.textContent=String(textoId(String(val))); c.appendChild(v); }
    else { c.setAttribute('t','inlineStr'); const is=hoja.doc.createElementNS(_NSX,'is'), te=hoja.doc.createElementNS(_NSX,'t');
      te.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve'); te.textContent=String(val); is.appendChild(te); c.appendChild(is); }
  };
  // Busca la opción exacta de la lista (sin importar tildes ni mayúsculas)
  const opcion=(c,val)=>{ if(val==null||val==='') return ''; const v=String(val).trim(); if(!c.lista||!c.ops.length) return v;
    const k=_normL(v), hit=c.ops.find(o=>_normL(o)===k); return hit||(c.libre?v:''); };
  const num=v=>/^\d+(?:[.,]\d+)?$/.test(String(v).trim())?Number(String(v).trim().replace(',','.')):v;
  let filasEscritas=0, sinFoto=0; const tocadas=new Set();
  const porHoja={}; L.lista.forEach(p=>{ (porHoja[pestanaDe[p.id]]=porHoja[pestanaDe[p.id]]||[]).push(p); });
  for(const nombreHoja in porHoja){
    const hoja=L.hojas[nombreHoja]; if(!hoja) continue;
    const C=pred=>hoja.cols.find(pred)||null, K=k=>C(c=>c.clave===k);
    const cTit=C(c=>c.clave.startsWith('titulo')), cPrecio=C(c=>c.clave.startsWith('precio')), cPeso=C(c=>c.clave.startsWith('pesofisico'));
    const atributos=hoja.cols.filter(c=>!_mlEsBase(c.clave));
    let fila=8; while(String(_leerCeldaX(_celdaX(hoja,fila,cTit.col,false),L.compartidos)||'').trim()) fila++;
    porHoja[nombreHoja].forEach(p=>{
      const at=ia.mapa[String(p.id)]||{}, ml=iaMl[String(p.id)]||{}, vals=ml.valores||{};
      const fotos=((p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[])).filter(u=>/^https?:\/\//i.test(u)).slice(0,10)
        .map(u=>'https://images.weserv.nl/?url='+encodeURIComponent(u)+'&w=1200&h=1200&fit=contain&cbg=white&output=jpg');
      if(!fotos.length) sinFoto++;
      const refBase=String(p.sku||'').trim()||('ART-'+p.id);
      const gtin=/^\d{8,14}$/.test(String(p.sku||'').trim())?String(p.sku).trim():'';
      const ficha=_txtPlano(p.ficha||'').split('\n').map(x=>x.trim()).filter(Boolean);
      const desc=[at.descripcion||_txtPlano(p.desc),
        ficha.length?'Ficha técnica:\n'+ficha.map(x=>'- '+x).join('\n'):'',
        at.modoUso?'Modo de uso:\n'+at.modoUso:'', at.contraindicaciones?'Recomendaciones:\n'+at.contraindicaciones:'',
        at.presentacion?'Presentación: '+at.presentacion:''].filter(Boolean).join('\n\n');
      const variantes=(p.tamanos&&p.tamanos.length)?p.tamanos.map(t=>({nom:t.t,suf:' '+t.t,sufRef:'-'+_slugRef(t.t),precio:t.p})):[{nom:'',suf:'',sufRef:'',precio:p.price}];
      variantes.forEach(v=>{
        const m=estimarMedidas(p,v.nom), w=(c,val)=>{ if(c) escribir(hoja,fila,c.col,val); };
        const tituloBase=ml.titulo||p.name;
        w(cTit,_mlTitulo(v.suf&&!tituloBase.includes(v.nom)?tituloBase.slice(0,60-v.suf.length)+v.suf:tituloBase));
        w(K('condicion'),opcion(K('condicion')||{},'Nuevo')||'Nuevo');
        const cG=K('codigouniversaldeproducto'); if(cG) w(cG,gtin||cG.ops.find(o=>/no tiene c[oó]digo/i.test(o))||'El producto no tiene código registrado');
        w(K('fotos'),fotos.join(','));
        w(K('sku'),refBase+v.sufRef);
        w(K('stock'),typeof p.cantidad==='number'?Math.max(0,p.cantidad):0);
        w(cPrecio,precioFinal(v.precio));
        const cF=K('formatodeventa'); if(cF) w(cF,opcion(cF,'Unidad'));
        w(K('descripcion'),desc.slice(0,50000));
        w(K('anchocm'),m.ancho); w(K('altocm'),m.alto); w(K('profundidadcm'),m.largo); w(cPeso,_mlPeso(p,m));
        w(K('cuotas'),cuotas); const cE=K('formadeenvio'); if(cE) w(cE,cE.ops[0]||'Mercado Envíos');
        w(K('costodeenvio'),costoEnv); w(K('retiroenpersona'),retiro); w(K('tipodegarantia'),garTipo);
        if(!/sin garant/i.test(garTipo)&&meses){ w(K('tiempodegarantia'),meses); const cU=K('unidaddetiempodegarantia'); if(cU) w(cU,opcion(cU,'meses')); }
        w(K('marca'),p.brand||'Genérica');
        w(K('modelo'),ml.modelo||String(p.sku||'').trim()||_mlTitulo(p.name).split(' ').slice(0,3).join(' '));
        w(K('linea'),ml.linea||p.brand||String(p.cat||''));
        atributos.forEach(c=>{
          let val=vals[c.titulo]; if(val==null) val=Object.entries(vals).find(([k])=>_normL(k)===c.clave)?.[1];
          if(val==null||val==='') return; const o=opcion(c,val); if(o!=='') w(c,num(o));
        });
        fila++; filasEscritas++;
      });
    });
    tocadas.add(hoja);
  }
  const ser=d=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'+new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>\s*/,'');
  tocadas.forEach(h=>L.zip.file(h.ruta,ser(h.doc)));
  if(sstRaiz){ const n=L.compartidos.length; sstRaiz.setAttribute('uniqueCount',String(n));
    if(sstRaiz.hasAttribute('count')) sstRaiz.setAttribute('count',String(Math.max(Number(sstRaiz.getAttribute('count'))||0,n)+filasEscritas*30));
    L.zip.file(L.rutaSst,ser(L.sst)); }
  const blob=await L.zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='mercadolibre-lleno-'+_fechaLocal()+'.xlsx';
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500);
  showToast('Planilla de Mercado Libre lista ✓ ('+filasEscritas+' filas'+(sinFoto?', '+sinFoto+' sin foto':'')+')','success');
  window._ml=null;
  if(g('vtex-sel')) g('vtex-sel').remove();
  }catch(e){ console.warn(e); showToast('No se pudo llenar la planilla: '+(e&&e.message||e),'error'); if(btn){ btn.disabled=false; btn.textContent='📥 Llenar y descargar'; } }
}

// ── Categorías de VTEX (belleza) ── se escriben como "Padre > Hija" para que no se confundan las repetidas
const VTEX_CATS=['Facial > Limpiadora','Facial > Hidratante','Facial > Antiedad','Facial > Ojos y pestañas','Facial > Despigmentante','Facial > Dermocosmetica','Facial > Protectores solares',
  'Corporal > Limpiadora','Corporal > Hidratante','Corporal > Calmante','Corporal > Anti estrías','Corporal > Bronceadores','Corporal > Acné','Corporal > Cicatrices','Corporal > Desodorante','Corporal > Despigmentante','Corporal > Manos y pies','Corporal > Dermocosmetica','Corporal > Portectores solares',
  'Capilar > Anticaída','Capilar > Anticaspa','Capilar > Acondicionador','Capilar > Reparadores','Capilar > Suplementos','Capilar > Dermocosmetica','Capilar > Shampoo',
  'Maquillaje > Rostro','Maquillaje > Ojos','Maquillaje > Labios','Suplementos y vitaminas','Perfumería > Perfumes de Mujer','Perfumería > Perfumes de Hombre',
  'Servicios de salud','Bienestar sexual','Electrodomésticos de Belleza > Planchas y Rizadores','Electrodomésticos de Belleza > Secadores','Electrodomésticos de Belleza > Maquinas de Afeitar'];
// Propone la categoría de VTEX con el nombre y la categoría que tiene en tu tienda (la IA la puede mejorar)
function categoriaVtexLocal(p){
  const n=' '+[p.name,p.subcat].join(' ').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()+' ';
  const cat=String(p.cat||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const corp=/corporal|cuerpo/.test(cat+n), cab=/cabello|capilar|pelo|barba|cejas/.test(cat+n);
  const R=[
    [/pestan|encrespador|cejas? /,/maquillaje/.test(cat)&&!/serum|crecimiento|aceite/.test(n)?'Maquillaje > Ojos':'Facial > Ojos y pestañas'],
    [/plancha|rizador|ondulador|buclera|alisador|cepillo secador/,'Electrodomésticos de Belleza > Planchas y Rizadores'],
    [/secador/,'Electrodomésticos de Belleza > Secadores'],
    [/maquina|afeitad|patiller|trimmer|cortapelo|rasurador|depilador/,'Electrodomésticos de Belleza > Maquinas de Afeitar'],
    [/perfume|colonia|fragancia|eau de/,/hombre|men |homme|masculin/.test(n)?'Perfumería > Perfumes de Hombre':'Perfumería > Perfumes de Mujer'],
    [/lubricante|intimo|sexual|retardante/,'Bienestar sexual'],
    [/esmalte| unas? |manicur|pedicur|cuticula| pies | manos | lima /,'Corporal > Manos y pies'],
    [/minoxidil|anticaida|caida|crecimiento|derma ?roller|microaguja|alopecia|calvicie/,'Capilar > Anticaída'],
    [/caspa/,'Capilar > Anticaspa'],
    [/shampoo|champu/,'Capilar > Shampoo'],
    [/acondicionador/,'Capilar > Acondicionador'],
    [/^(?!.*(serum|crema|locion|tonico|aceite|shampoo|gel )).*(biotina|vitamina|suplemento|capsula|gomita|colageno hidrolizado)/,cab?'Capilar > Suplementos':'Suplementos y vitaminas'],
    [/tinte|keratina|tratamiento capilar|mascarilla capilar|reparador|termoprotector|aceite capilar/,'Capilar > Reparadores'],
    [/labial|gloss|lip |labios/,'Maquillaje > Labios'],
    [/pestanina|rimel|delineador|sombra|paleta de sombras/,'Maquillaje > Ojos'],
    [/base (liquida|de maquillaje|en polvo|compacta|mate)|corrector|polvo compacto|polvos|rubor|iluminador|primer|contorno|bronzer/,'Maquillaje > Rostro'],
    [/protector solar|bloqueador|solar|spf/,corp?'Corporal > Portectores solares':'Facial > Protectores solares'],
    [/autobronce|bronceador/,'Corporal > Bronceadores'],
    [/acne|espinilla|grano/,'Corporal > Acné'],
    [/cicatri/,'Corporal > Cicatrices'],
    [/estria/,'Corporal > Anti estrías'],
    [/desodorante|antitranspirante/,'Corporal > Desodorante'],
    [/mancha|despigment|aclarante|blanquead/,corp?'Corporal > Despigmentante':'Facial > Despigmentante'],
    [/calmante|after shave|aloe/,'Corporal > Calmante'],
    [/antiedad|anti edad|arruga|retinol|colageno/,'Facial > Antiedad'],
    [/limpiador|limpiadora|jabon|micelar|desmaquill|exfolia/,corp?'Corporal > Limpiadora':'Facial > Limpiadora'],
    [/hidrat|crema|serum|hialuronico|locion/,corp?'Corporal > Hidratante':'Facial > Hidratante']
  ];
  for(const [re,c] of R){ if(re.test(n)) return c; }
  if(/cabello|capilar|barba/.test(cat)) return 'Capilar > Reparadores';
  if(/maquillaje/.test(cat)) return 'Maquillaje > Rostro';
  if(/corporal/.test(cat)) return 'Corporal > Hidratante';
  if(/skin|facial|rostro/.test(cat)) return 'Facial > Hidratante';
  return '';
}

// La IA lee nombre + descripción de cada producto y propone sus atributos (INVIMA solo si aparece escrito)
async function atributosConIA(lista){
  const mapa={}; let hechos=0, fallos=0;
  const lotes=[]; for(let i=0;i<lista.length;i+=3) lotes.push(lista.slice(i,i+3));
  const pedir=async lote=>{
    try{
      const r=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({modo:'atributos',categorias:VTEX_CATS,productos:lote.map(p=>({id:String(p.id),nombre:p.name,categoria:[p.cat,p.subcat].filter(Boolean).join(' > '),
          texto:(_txtPlano(p.desc)+' '+_txtPlano(p.ficha||'')).trim()}))})});
      const d=await r.json();
      (d.atributos||[]).forEach(a=>{ mapa[String(a.id)]=a; });
      fallos+=lote.filter(p=>!mapa[String(p.id)]).length;
    }catch(e){ fallos+=lote.length; }
    hechos+=lote.length;
    showToast('✨ Escribiendo descripciones con IA… '+Math.min(hechos,lista.length)+'/'+lista.length,'success');
  };
  showToast('✨ Escribiendo descripciones con IA… 0/'+lista.length,'success');
  for(let i=0;i<lotes.length;i+=3) await Promise.all(lotes.slice(i,i+3).map(pedir)); // 3 tandas a la vez
  return {mapa,fallos};
}

async function generarExcelVTEX(lista,op){
  op=op||{};
  showToast('Armando el Excel…','success');
  try{ await cargarLibreriaExcel(); }catch(e){ showToast('No se pudo cargar el generador de Excel. Revisa tu conexión.','error'); return false; }
  const enc=['APROBADO','NOMBRE','MARCA','CATEGORÍA','CATEGORÍA EN TU TIENDA','CÓDIGO DE REFERENCIA','EAN','DESCRIPCIÓN',
    'PESO (KG)','ANCHURA','ALTURA','LONGITUD','GARANTÍA','MODO DE USO','COMPONENTES','CONTRAINDICACIONES','PRESENTACIÓN','INVIMA',
    'PRECIO','PRECIO ANTES','STOCK','IMÁGENES','Imagen 2','Imagen 3','Imagen 4','Imagen 5'];
  let ia={mapa:{},fallos:0};
  if(op.ia) ia=await atributosConIA(lista);
  const filas=[enc]; let sinFoto=0, sinMarca=0;
  lista.forEach(p=>{
    const at=ia.mapa[String(p.id)]||{};
    const fotos=((p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[])).filter(u=>/^https?:\/\//i.test(u));
    if(!fotos.length) sinFoto++;
    if(!p.brand) sinMarca++;
    const refBase=String(p.sku||'').trim()||('ART-'+p.id);
    const catTienda=[p.cat,p.subcat].filter(Boolean).join(' > ');
    const desc=(at.descripcion||_txtPlano(p.desc))+((p.colores&&p.colores.length)?'\n\nDisponible en varios tonos.':'');
    // Si tiene tamaños, cada tamaño va como un producto aparte (precio distinto)
    const variantes=(p.tamanos&&p.tamanos.length)?p.tamanos.map(t=>({nom:t.t,sufNom:' - '+t.t,sufRef:'-'+_slugRef(t.t),precio:t.p,antes:''})):[{nom:'',sufNom:'',sufRef:'',precio:p.price,antes:p.oldPrice||''}];
    variantes.forEach(v=>{
      const ref=refBase+v.sufRef;
      const m=estimarMedidas(p,v.nom);
      const pres=v.nom?((at.presentacion?at.presentacion+' · ':'')+'Tamaño: '+v.nom):(at.presentacion||'');
      filas.push(['', p.name+v.sufNom, p.brand||'', (at.categoria&&VTEX_CATS.indexOf(at.categoria)>-1?at.categoria:categoriaVtexLocal(p)), catTienda, ref, ref, desc,
        PESO_VTEX_KG, m.ancho, m.alto, m.largo, '3 días', at.modoUso||'', at.componentes||'', at.contraindicaciones||'', pres, at.invima||'',
        v.precio||'', v.antes, (typeof p.cantidad==='number'?p.cantidad:''), fotos[0]||'', fotos[1]||'', fotos[2]||'', fotos[3]||'', fotos[4]||'']);
    });
  });
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet(filas);
  ws['!cols']=[10,38,18,30,28,20,20,60,10,10,10,10,10,30,30,30,22,16,12,12,8,45,45,45,45,45].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb,ws,'PRODUCTOS_MARKET');
  const guia=[
    ['CÓMO USAR ESTE EXCEL'],[''],
    ['1. La CATEGORÍA de VTEX ya viene propuesta ('+(op.ia?'la eligió la IA':'según el nombre y la categoría de tu tienda')+'): revísala. Si alguna quedó vacía, escríbela como Padre > Hija (ej: Capilar > Anticaída). La columna "CATEGORÍA EN TU TIENDA" es solo de guía: no se sube.'],
    ['2. El PESO quedó en 1 kg y las MEDIDAS (cm) son aproximadas según el tipo de producto: corrige las que no cuadren.'],
    [op.ia?'3. La DESCRIPCIÓN (llamativa y pensada para SEO) y los ATRIBUTOS (modo de uso, componentes, contraindicaciones, presentación) los escribió la IA: revísalos. El INVIMA solo se llenó si estaba escrito en tu descripción.'+(ia.fallos?' ('+ia.fallos+' productos quedaron sin atributos: llénalos a mano.)':''):'3. Si quieres, llena INVIMA, modo de uso, componentes, contraindicaciones y presentación.'],
    ['4. En APROBADO escribe SI en los productos que quieras subir.'],
    ['5. Sube este archivo a Google Drive → ábrelo → Archivo → Guardar como hoja de cálculo de Google.'],
    ['6. En esa hoja de Google: menú VTEX → "Revisar hoja" y luego "Subir aprobados".'],[''],
    ['Notas'],
    ['• Productos en este Excel: '+lista.length+' ('+(filas.length-1)+' filas: si un producto tiene tamaños, va una fila por tamaño).'],
    ['• El EAN quedó igual al código de referencia y la garantía en "3 días", como manejas en VTEX.'],
    ['• Productos sin foto con link: '+sinFoto+' (VTEX necesita al menos una URL de imagen).'],
    ['• Productos sin marca: '+sinMarca+' (escríbela antes de subir).']
  ];
  const wg=XLSX.utils.aoa_to_sheet(guia); wg['!cols']=[{wch:130}];
  XLSX.utils.book_append_sheet(wb,wg,'INSTRUCCIONES');
  const hoy=_fechaLocal();
  XLSX.writeFile(wb,'productos-para-vtex-'+hoy+'.xlsx');
  showToast('Excel descargado ✓ ('+lista.length+' productos'+(op.ia&&ia.fallos?', '+ia.fallos+' sin atributos de IA':'')+')','success');
  return true;
}

function exportarBackupProductos(){
  if(!products.length){showToast('No hay productos para exportar','error');return}
  // Generar CSV nativo (Excel lo abre perfecto) - sin depender de librerías
  const cols=['ID','Nombre','Marca','SKU','Categoria','Subcategoria','Precio','Estado','Destacado','Estrellas','Colores','Descripcion','Foto','Emoji'];
  const esc=v=>{
    let s=(v===null||v===undefined)?'':String(v);
    s=s.replace(/"/g,'""');
    return `"${s}"`;
  };
  let csv=cols.join(',')+'\n';
  products.forEach(p=>{
    const fila=[
      p.id, p.name||'', p.brand||'', p.sku||'', p.cat||'', p.subcat||'',
      p.price||0, p.stock||'disponible', p.destacado?'Sí':'No', p.stars||'',
      p.colors||'', p.desc||'', p.img||'', p.emoji||''
    ];
    csv+=fila.map(esc).join(',')+'\n';
  });
  // BOM para que Excel lea bien los acentos
  const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  const fecha=_fechaLocal();
  a.download=`backup-artemisa-${fecha}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('✓ Backup descargado','success');
}

async function importarBackupProductos(input){
  const file=input.files[0];if(!file)return;
  if(!confirm('Esto agregará o actualizará los productos del archivo. ¿Continuar?')){input.value='';return}
  try{
    let filas=[];
    const esCSV=file.name.toLowerCase().endsWith('.csv');
    if(esCSV){
      const texto=await file.text();
      filas=parseCSVBackup(texto);
    }else{
      await cargarSheetJS();
      const buf=await file.arrayBuffer();
      const wb=XLSX.read(buf,{type:'array'});
      const ws=wb.Sheets[wb.SheetNames[0]];
      filas=XLSX.utils.sheet_to_json(ws);
    }
    if(!filas.length){showToast('El archivo está vacío','error');return}
    let ok=0;
    for(const f of filas){
      const prod={
        id:parseInt(f.ID)||Date.now()+Math.floor(Math.random()*1000),
        name:f.Nombre||'Sin nombre',
        brand:f.Marca||null,
        sku:f.SKU||'',
        cat:f.Categoria||'Cabello',
        subcat:f.Subcategoria||null,
        price:parseInt(f.Precio)||0,
        oldPrice:null,
        stock:f.Estado||'disponible',
        destacado:(f.Destacado==='Sí'||f.Destacado===true),
        stars:f.Estrellas||'★★★★★',
        colors:f.Colores||null,
        desc:f.Descripcion||'',
        img:f.Foto||null,
        emoji:f.Emoji||'🧴'
      };
      await guardarProductoFirebase(prod);
      const idx=products.findIndex(x=>x.id===prod.id);
      if(idx>=0)products[idx]=prod;else products.push(prod);
      ok++;
    }
    renderStoreGrid('Todos');renderDestacados();renderAdminTable();updateDash();
    updateBrandFilters();updateSubcatFilters();
    showToast(`✓ ${ok} productos restaurados`,'success');
  }catch(e){showToast('Error al leer el archivo','error')}
  input.value='';
}

function parseCSVBackup(texto){
  texto=texto.replace(/^\ufeff/,'');
  const lineas=[];
  let campo='',fila=[],enComillas=false;
  for(let i=0;i<texto.length;i++){
    const c=texto[i],sig=texto[i+1];
    if(enComillas){
      if(c==='"'&&sig==='"'){campo+='"';i++;}
      else if(c==='"'){enComillas=false;}
      else campo+=c;
    }else{
      if(c==='"')enComillas=true;
      else if(c===','){fila.push(campo);campo='';}
      else if(c==='\n'||c==='\r'){
        if(campo!==''||fila.length){fila.push(campo);lineas.push(fila);fila=[];campo='';}
        if(c==='\r'&&sig==='\n')i++;
      }else campo+=c;
    }
  }
  if(campo!==''||fila.length){fila.push(campo);lineas.push(fila);}
  if(lineas.length<2)return [];
  const headers=lineas[0];
  return lineas.slice(1).map(l=>{
    const obj={};
    headers.forEach((h,i)=>obj[h]=l[i]||'');
    return obj;
  });
}

let _qPanel='';
function searchProds(q){
  _qPanel=q||'';
  const terms=normTxt(q).split(' ').filter(Boolean);
  const coincide=(hay,t)=>hay.includes(t)||(t.length>3&&t.endsWith('s')&&hay.includes(t.slice(0,-1)))||(t.length>2&&hay.includes(t+'s'));
  const rows=g('admin-prod-table').querySelectorAll('tr');
  rows.forEach(r=>{
    if(!terms.length){r.style.display='';return;}
    const idm=(r.id||'').match(/^fila-(.+)$/);
    let hay;
    if(idm){const p=products.find(x=>String(x.id)===idm[1]);hay=p?normTxt([p.name,p.cat,p.subcat,p.brand,p.desc,p.ficha,p.sku].filter(Boolean).join(' ')):normTxt(r.textContent);}
    else hay=normTxt(r.textContent);
    r.style.display=terms.every(t=>coincide(hay,t))?'':'none';
  });
}
function filterAdminCat(cat){
  const rows=g('admin-prod-table').querySelectorAll('tr');
  rows.forEach(r=>{r.style.display=!cat||r.textContent.includes(cat)?'':'none'});
}

// ══ MODAL PRODUCTO ══
const EMOJIS_LIST=['✨','💄','🧴','🧖','💆','👁️','🌸','🚿','🎨','🌺','💅','🪞','🧼','💊','🌿','🍃','💋','🎀','🫧','🩷'];
// ══ PALETA DE COLORES (elegir sin escribir) ══
const PALETA_COLORES=[
  // Nudes / pieles / tonos cálidos
  {n:'Marfil',h:'#F3EAD3'},{n:'Hueso',h:'#EDE8DC'},{n:'Crema',h:'#F7E9CD'},{n:'Beige Claro',h:'#EAD9BF'},{n:'Natural',h:'#E3C9A8'},{n:'Nude',h:'#E3BBA1'},{n:'Nude Rosado',h:'#E8C4C0'},{n:'Arena',h:'#D8B894'},{n:'Taupe',h:'#8B8178'},{n:'Durazno',h:'#FFCBA4'},{n:'Melocotón',h:'#FFB07C'},{n:'Salmón',h:'#FA8072'},{n:'Champaña',h:'#F1E1C6'},{n:'Miel',h:'#C8963E'},{n:'Dorado',h:'#C9A227'},{n:'Canela',h:'#A9622B'},{n:'Terracota',h:'#C56A4E'},{n:'Cobre',h:'#B05A2A'},{n:'Bronce',h:'#CD7F32'},{n:'Ladrillo',h:'#9E3B2E'},
  // Cabello
  {n:'Rubio Platino',h:'#EDE6D6'},{n:'Rubio Claro',h:'#E6C98F'},{n:'Rubio',h:'#D4A95E'},{n:'Rubio Ceniza',h:'#C9BBA0'},{n:'Rubio Oscuro',h:'#B07E3B'},{n:'Castaño Claro',h:'#8B5A2B'},{n:'Castaño',h:'#6B4226'},{n:'Chocolate',h:'#4B2E1E'},{n:'Chocolate Oscuro',h:'#3A2317'},{n:'Caoba',h:'#6E2C1E'},{n:'Café',h:'#6D4C41'},{n:'Marrón',h:'#5D4037'},
  // Neutros
  {n:'Negro',h:'#111111'},{n:'Grafito',h:'#3B3B3B'},{n:'Carbón',h:'#36454F'},{n:'Gris',h:'#808080'},{n:'Gris Claro',h:'#C0C0C0'},{n:'Plateado',h:'#C7CCD1'},{n:'Perla',h:'#EAE6DA'},{n:'Blanco',h:'#FFFFFF'},
  // Rosas / rojos
  {n:'Rosa',h:'#E6A6B8'},{n:'Rosa Palo',h:'#E7C2CB'},{n:'Rosa Dorado',h:'#B76E79'},{n:'Rosa Neón',h:'#FF44CC'},{n:'Fucsia',h:'#D81B60'},{n:'Fucsia Neón',h:'#FF2E88'},{n:'Coral',h:'#FF6F61'},{n:'Rojo',h:'#D32F2F'},{n:'Rojo Cereza',h:'#A4133C'},{n:'Vino',h:'#7B1E3A'},{n:'Borgoña',h:'#5C1A2B'},{n:'Ciruela',h:'#6A1B4D'},{n:'Rojizo',h:'#8B2E2E'},
  // Morados / azules
  {n:'Morado',h:'#7E57C2'},{n:'Uva',h:'#5E35B1'},{n:'Lila',h:'#C9A0DC'},{n:'Lavanda',h:'#B39DDB'},{n:'Azul',h:'#1E88E5'},{n:'Azul Rey',h:'#1A237E'},{n:'Azul Marino',h:'#1B2A4A'},{n:'Azul Claro',h:'#90CAF9'},{n:'Celeste',h:'#BBDEFB'},{n:'Turquesa',h:'#26C6DA'},{n:'Aqua',h:'#2BC4B4'},
  // Verdes / amarillos / naranjas
  {n:'Verde',h:'#43A047'},{n:'Verde Esmeralda',h:'#1E8E5A'},{n:'Verde Menta',h:'#A8E6CF'},{n:'Menta',h:'#B6E8D8'},{n:'Verde Oliva',h:'#808000'},{n:'Verde Militar',h:'#4B5320'},{n:'Verde Neón',h:'#39FF14'},{n:'Amarillo',h:'#FDD835'},{n:'Amarillo Neón',h:'#FFF700'},{n:'Mostaza',h:'#D4A017'},{n:'Naranja',h:'#FB8C00'},{n:'Naranja Neón',h:'#FF6700'},
  // Acabados especiales (efecto degradado)
  {n:'Tornasol',h:'linear-gradient(135deg,#b8f2e6,#ffd6e8,#c9b8f2,#b8e0f2)'},
  {n:'Holográfico',h:'linear-gradient(135deg,#ff9a9e,#a1c4fd,#c2e9fb,#fbc2eb,#fdcbf1)'},
  {n:'Nacarado',h:'linear-gradient(135deg,#f5f0e8,#e8e0f0,#f0e8f0)'},
  {n:'Multicolor',h:'linear-gradient(90deg,#e53935,#fb8c00,#fdd835,#43a047,#1e88e5,#8e24aa)'},
  {n:'Dorado Metálico',h:'linear-gradient(135deg,#f9e29c,#c9a227,#f9e29c)'},
  {n:'Plateado Metálico',h:'linear-gradient(135deg,#e8e8e8,#9e9e9e,#f5f5f5)'},
  {n:'Rosa Metálico',h:'linear-gradient(135deg,#f6c9d4,#b76e79,#f6c9d4)'},
  {n:'Cobre Metálico',h:'linear-gradient(135deg,#e0a080,#b05a2a,#e0a080)'}
];
let coloresProd=[]; // [{name,hex}] del producto que se está editando
function renderPaleta(){
  const cont=g('paleta-colores');if(!cont)return;
  cont.innerHTML=PALETA_COLORES.map(c=>`<div title="${c.n}" onclick="agregarColorProd('${c.h}','${c.n}')" style="width:26px;height:26px;border-radius:5px;cursor:pointer;background:${c.h};border:1px solid rgba(0,0,0,.15);flex-shrink:0"></div>`).join('');
}
function agregarColorProd(hex,name){
  if(coloresProd.some(c=>(c.hex||'').toLowerCase()===hex.toLowerCase()))return; // evita duplicado
  coloresProd.push({name:name||'',hex,stock:1});
  renderColoresElegidos();
}
// Pone en mayúscula inicial cada palabra (café oscuro -> Café Oscuro)
function _tituloColor(s){return String(s||'').split(' ').map(w=>w?w.charAt(0).toUpperCase()+w.slice(1):w).join(' ');}
// Lista unificada para buscar: paleta visual + diccionario de colores con nombre
let _listaBuscarColor=null;
function listaBuscarColor(){
  if(_listaBuscarColor)return _listaBuscarColor;
  const vistos=new Set(), out=[];
  (typeof PALETA_COLORES!=='undefined'?PALETA_COLORES:[]).forEach(c=>{const k=(c.n||'').toLowerCase();if(k&&!vistos.has(k)){vistos.add(k);out.push({n:c.n,h:c.h});}});
  try{ for(const [k,v] of Object.entries(colorMap)){ if(!vistos.has(k)){vistos.add(k);out.push({n:_tituloColor(k),h:v});} } }catch(e){}
  _listaBuscarColor=out; return out;
}
// Buscador de colores del panel: escribe "café", "rojo"… y muestra coincidencias para agregar
function buscarColorPanel(q){
  const cont=g('paleta-colores');if(!cont)return;
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  const qq=norm(q);
  if(!qq){ renderPaleta(); return; }
  const res=listaBuscarColor().filter(c=>norm(c.n).includes(qq)).slice(0,60);
  const esc=t=>String(t).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  if(!res.length){ cont.innerHTML='<div style="font-size:12px;color:var(--gray);padding:6px">Sin resultados para “'+esc(q)+'”. Usa el selector de abajo para ponerlo a mano.</div>'; return; }
  cont.innerHTML=res.map(c=>`<div title="${c.n}" onclick="agregarColorProd('${c.h}','${c.n.replace(/'/g,'')}')" style="display:flex;align-items:center;gap:6px;cursor:pointer;background:#fff;border:1px solid var(--border);border-radius:14px;padding:3px 10px 3px 4px"><span style="width:18px;height:18px;border-radius:50%;background:${c.h};border:1px solid rgba(0,0,0,.15);flex-shrink:0"></span><span style="font-size:11px;color:#333;white-space:nowrap">${c.n}</span></div>`).join('');
}
function quitarColorProd(i){coloresProd.splice(i,1);renderColoresElegidos();}

// ══ TONOS DE TINTE LISSIA (con y sin amoníaco) ══
// Rojo en la carta = CON amoníaco · Verde = SIN amoníaco. Hex aproximado (ajustable con el selector).
const TINTES_LISSIA={
  con:[
    {c:'1-0',n:'Negro Natural Esencia Onix',h:'#1a1512'},
    {c:'3-0',n:'Castaño Oscuro Natural Esencia',h:'#3b2a20'},
    {c:'4-0',n:'Castaño Medio Natural Esencia',h:'#4e3628'},
    {c:'5-0',n:'Castaño Claro Natural Esencia',h:'#6b4a32'},
    {c:'6-0',n:'Rubio Oscuro Natural Esencia',h:'#8a6a46'},
    {c:'7-0',n:'Rubio Mediano Natural Esencia',h:'#a98557'},
    {c:'8-0',n:'Rubio Claro Natural Esencia',h:'#c6a876'},
    {c:'9-0',n:'Rubio Muy Claro Natural Esencia',h:'#ddc79a'},
    {c:'6-1',n:'Rubio Oscuro Ceniza Gris',h:'#6f665b'},
    {c:'7-1',n:'Rubio Mediano Ceniza Gris',h:'#8a8175'},
    {c:'8-1',n:'Rubio Claro Gris',h:'#a89f91'},
    {c:'8-11',n:'Rubio Ceniza Gris Muy Profundo',h:'#3f3b36'},
    {c:'9-1',n:'Rubio Extraclaro Gris',h:'#c3bcac'},
    {c:'6-2',n:'Rubio Oscuro Mate Verdemar',h:'#6b6a4f'},
    {c:'7-2',n:'Rubio Mediano Mate Verdemar',h:'#86855f'},
    {c:'8-2',n:'Rubio Claro Mate Verdemar',h:'#a3a074'},
    {c:'9-2',n:'Rubio Extraclaro Mate Verdemar',h:'#c0bd8f'},
    {c:'6-3',n:'Rubio Oscuro Dorado Brillante',h:'#7c5a2f'},
    {c:'7-3',n:'Rubio Avellana Brillante',h:'#a67c3e'},
    {c:'8-3',n:'Rubio Claro Dorado Brillante',h:'#c59a4f'},
    {c:'5-4',n:'Rubí',h:'#6e1f2a'},
    {c:'6-4',n:'Rojo Pasión',h:'#7e2230'},
    {c:'8-4',n:'Rubio Claro Rojo Rubí',h:'#9a3b3f'},
    {c:'8-43',n:'Rojo Cobrizo',h:'#a84b2a'},
    {c:'6-45',n:'Rubio Oscuro Rojizo Caoba',h:'#5e2a28'},
    {c:'8-46',n:'Rojo Cereza',h:'#7a1f2b'},
    {c:'5-5',n:'Caoba',h:'#4e221f'},
    {c:'6-5',n:'Rubio Oscuro Caoba',h:'#5c2a24'},
    {c:'5-7',n:'Chocolate',h:'#3f2a24'},
    {c:'6-7',n:'Rubio Oscuro Marrón Cacao',h:'#4a342a'},
    {c:'6-74',n:'Rubio Oscuro Marrón Rojizo',h:'#553029'},
    {c:'7-7',n:'Chocolate Mediano',h:'#5a4034'},
    {c:'7-77',n:'Rubio Medio Marrón Intenso',h:'#4d382c'},
    {c:'8-7',n:'Rubio Claro Marrón Cacao',h:'#6e4f3c'},
    {c:'4-64',n:'Rojo Berenjena',h:'#3a2230'},
    {c:'1-1',n:'Negro Azul',h:'#15171f'},
    {c:'1-6',n:'Negro Violeta',h:'#1a1420'}
  ],
  sin:[
    {c:'1-0',n:'Negro Natural',h:'#1a1512'},
    {c:'3-0',n:'Castaño Oscuro Natural',h:'#3b2a20'},
    {c:'4-0',n:'Castaño Medio Natural',h:'#4e3628'},
    {c:'5-0',n:'Castaño Claro Natural',h:'#6b4a32'},
    {c:'6-0',n:'Rubio Oscuro Natural',h:'#8a6a46'},
    {c:'7-0',n:'Rubio Medio Natural',h:'#a98557'},
    {c:'8-0',n:'Rubio Claro Natural',h:'#c6a876'},
    {c:'7-11',n:'Rubio Cenizo',h:'#8a8175'},
    {c:'8-1',n:'Rubio Claro Cenizo',h:'#a89f91'},
    {c:'6-2',n:'Rubio Oscuro Mate',h:'#6b6a4f'},
    {c:'8-2',n:'Rubio Claro Mate',h:'#a3a074'},
    {c:'7-3',n:'Rubio Medio Dorado',h:'#a67c3e'},
    {c:'8-3',n:'Rubio Claro Dorado',h:'#c59a4f'},
    {c:'7-44',n:'Rojo Fuego',h:'#8a2a22'},
    {c:'5-7',n:'Chocolate Malva',h:'#3f2a24'},
    {c:'6-68',n:'Violeta Púrpura',h:'#3b2740'},
    {c:'1-11',n:'Negro Azul',h:'#15171f'}
  ]
};
function cargarTintesLissia(variante){
  const lista=TINTES_LISSIA[variante==='sin'?'sin':'con']||[];
  let agregados=0;
  lista.forEach(t=>{
    const nombre=t.c+' '+t.n;
    if(coloresProd.some(c=>(c.name||'').toLowerCase()===nombre.toLowerCase()))return;
    coloresProd.push({name:nombre,hex:t.h,auto:false,stock:1});
    agregados++;
  });
  renderColoresElegidos();
  if(typeof showToast==='function')showToast('Se agregaron '+agregados+' tonos Lissia '+(variante==='sin'?'sin':'con')+' amoníaco 🌸',agregados?'success':'error');
}
// ══ TINTES IGORA ROYAL (tonos vendibles, sin extravagantes) ══
const TINTES_IGORA=[{c:'3-0',n:'Castaño Oscuro Natural',h:'#13190d'},{c:'4-0',n:'Castaño Medio Natural',h:'#252719'},{c:'5-0',n:'Castaño Claro Natural',h:'#2d291d'},{c:'6-0',n:'Rubio Oscuro Natural',h:'#3d392c'},{c:'7-0',n:'Rubio Medio Natural',h:'#5a4d3a'},{c:'8-0',n:'Rubio Claro Natural',h:'#8a7254'},{c:'9-0',n:'Rubio Muy Claro Natural',h:'#a68a66'},{c:'10-0',n:'Rubio Platino Natural',h:'#e4cba8'},{c:'12-0',n:'Súper Aclarante Natural',h:'#ead7b4'},{c:'5-00',n:'Castaño Claro Natural Intenso',h:'#2b2318'},{c:'6-00',n:'Rubio Oscuro Natural Intenso',h:'#3a2d1f'},{c:'7-00',n:'Rubio Medio Natural Intenso',h:'#554636'},{c:'8-00',n:'Rubio Claro Natural Intenso',h:'#7c6448'},{c:'9-00',n:'Rubio Muy Claro Natural Intenso',h:'#a48a66'},{c:'5-1',n:'Castaño Claro Ceniza',h:'#1f1b16'},{c:'6-1',n:'Rubio Oscuro Ceniza',h:'#2a2620'},{c:'7-1',n:'Rubio Medio Ceniza',h:'#4a443c'},{c:'8-1',n:'Rubio Claro Ceniza',h:'#6a6054'},{c:'9-1',n:'Rubio Muy Claro Ceniza',h:'#9a9184'},{c:'10-1',n:'Rubio Platino Ceniza',h:'#e3d4ba'},{c:'12-1',n:'Súper Aclarante Ceniza',h:'#e8dcc0'},{c:'6-4',n:'Rubio Oscuro Beige',h:'#36301f'},{c:'7-4',n:'Rubio Medio Beige',h:'#6a5740'},{c:'8-4',n:'Rubio Claro Beige',h:'#8a7254'},{c:'9-4',n:'Rubio Muy Claro Beige',h:'#a98c68'},{c:'10-4',n:'Rubio Platino Beige',h:'#e6cba4'},{c:'12-4',n:'Súper Aclarante Beige',h:'#ecd9b4'},{c:'5-5',n:'Castaño Claro Dorado',h:'#2a1f12'},{c:'6-5',n:'Rubio Oscuro Dorado',h:'#4a3a24'},{c:'7-5',n:'Rubio Medio Dorado',h:'#8a6238'},{c:'8-5',n:'Rubio Claro Dorado',h:'#97764a'},{c:'5-57',n:'Castaño Claro Dorado Cobrizo',h:'#4a2d28'},{c:'7-57',n:'Rubio Medio Dorado Cobrizo',h:'#79503a'},{c:'9-57',n:'Rubio Muy Claro Dorado Cobrizo',h:'#b2824f'},{c:'7-46',n:'Rubio Medio Nude',h:'#6e5240'},{c:'8-46',n:'Rubio Claro Nude',h:'#b89175'},{c:'9-46',n:'Rubio Muy Claro Nude',h:'#ceab8c'},{c:'10-46',n:'Rubio Platino Nude',h:'#e4c6a4'},{c:'4-13',n:'Castaño Medio Ceniza Mate',h:'#16231f'},{c:'5-63',n:'Castaño Claro Marrón Mate',h:'#6e5a46'},{c:'4-6',n:'Castaño Medio Marrón',h:'#2a1e16'},{c:'5-6',n:'Castaño Claro Marrón',h:'#3a2418'},{c:'6-6',n:'Rubio Oscuro Marrón',h:'#43352c'},{c:'4-68',n:'Castaño Medio Marrón Rojo',h:'#231712'},{c:'5-68',n:'Castaño Claro Marrón Rojo',h:'#3a241c'},{c:'6-68',n:'Rubio Oscuro Marrón Rojo',h:'#46362c'},{c:'3-65',n:'Castaño Oscuro Marrón Dorado',h:'#241a12'},{c:'4-65',n:'Castaño Medio Marrón Dorado',h:'#2d2118'},{c:'5-65',n:'Castaño Claro Marrón Dorado',h:'#38301c'},{c:'6-63',n:'Rubio Oscuro Marrón Mate',h:'#6a5a44'},{c:'6-77',n:'Rubio Oscuro Cobrizo Intenso',h:'#9b3f22'},{c:'7-77',n:'Rubio Medio Cobrizo Intenso',h:'#a44a24'},{c:'8-77',n:'Rubio Claro Cobrizo Intenso',h:'#b05a30'},{c:'6-7',n:'Rubio Oscuro Cobrizo',h:'#7a3a22'},{c:'7-7',n:'Rubio Medio Cobrizo',h:'#9c4e2a'},{c:'4-88',n:'Castaño Medio Rojo Intenso',h:'#3a1e1c'},{c:'5-88',n:'Castaño Claro Rojo Intenso',h:'#5c201d'},{c:'6-88',n:'Rubio Oscuro Rojo Intenso',h:'#5a211f'},{c:'4-99',n:'Castaño Medio Violeta',h:'#1b1526'},{c:'7-50',n:'Rubio Medio Dorado Natural',h:'#6a4f36'},{c:'8-50',n:'Rubio Claro Dorado Natural',h:'#8a6a44'},{c:'9-50',n:'Rubio Muy Claro Dorado Natural',h:'#b2894f'},{c:'6-60',n:'Rubio Oscuro Marrón Natural',h:'#4a3a2c'},{c:'7-60',n:'Rubio Medio Marrón Natural',h:'#6a4f3a'},{c:'8-60',n:'Rubio Claro Marrón Natural',h:'#8a6c50'},{c:'7-70',n:'Rubio Medio Cobrizo Natural',h:'#7a4a32'},{c:'9-40',n:'Rubio Muy Claro Beige Natural',h:'#a98c68'},{c:'10-14',n:'Rubio Platino Ceniza Beige',h:'#e6d6ba'},{c:'10-21',n:'Rubio Platino Humo',h:'#dcdcd4'}];
function cargarIgora(){
  let agregados=0;
  TINTES_IGORA.forEach(t=>{
    const nombre=t.c+' '+t.n;
    if(coloresProd.some(c=>(c.name||'').toLowerCase()===nombre.toLowerCase()))return;
    coloresProd.push({name:nombre,hex:t.h,auto:false,stock:1});
    agregados++;
  });
  renderColoresElegidos();
  if(typeof showToast==='function')showToast('Se agregaron '+agregados+' tonos Igora Royal 🌸',agregados?'success':'error');
}

// ══ ESMALTES (semipermanentes MundiBelleza) ══
const ESMALTES={
  winColor:[{c:'5001',h:'#000000'},{c:'5003',h:'#c60833'},{c:'5007',h:'#ff0c6a'},{c:'5008',h:'#fd94a2'},{c:'5009',h:'#edabbe'},{c:'5010',h:'#ffb4cc'},{c:'5011',h:'#f0b3a0'},{c:'5012',h:'#ff8f8f'},{c:'5013',h:'#c26983'},{c:'5014',h:'#ff7eac'},{c:'5016',h:'#ae746d'},{c:'5017',h:'#a25678'},{c:'5018',h:'#ff4f8a'},{c:'5019',h:'#dd0404'},{c:'5020',h:'#950003'},{c:'5021',h:'#940303'},{c:'5023',h:'#700029'},{c:'5029',h:'#80a5a2'},{c:'5032',h:'#749390'},{c:'5033',h:'#6f8b8a'},{c:'5034',h:'#09457c'},{c:'5036',h:'#0d58c7'},{c:'5037',h:'#ffa2de'},{c:'5038',h:'#de8191'},{c:'5039',h:'#ff65a1'},{c:'5040',h:'#df7da3'},{c:'5042',h:'#ff2586'},{c:'5043',h:'#ba006a'},{c:'5044',h:'#ff0062'},{c:'5046',h:'#442073'},{c:'5047',h:'#29124a'},{c:'5048',h:'#1b007b'},{c:'5052',h:'#5db8e3'},{c:'5054',h:'#2ea3dd'},{c:'5055',h:'#2693c7'},{c:'5056',h:'#2798c2'},{c:'5057',h:'#1b0d44'},{c:'5058',h:'#0a2e74'},{c:'5059',h:'#1973ca'},{c:'5060',h:'#462375'},{c:'5062',h:'#fec269'},{c:'5065',h:'#d5b247'},{c:'5067',h:'#ff8f58'},{c:'5068',h:'#f49a49'},{c:'5069',h:'#ff3f45'},{c:'5070',h:'#fb4a08'},{c:'5071',h:'#ff4e2e'},{c:'5072',h:'#e62d0a'},{c:'5073',h:'#f5abe9'},{c:'5080',h:'#8586d8'},{c:'5082',h:'#eb0897'},{c:'5083',h:'#e10d93'},{c:'5084',h:'#f50075'},{c:'5087',h:'#f5f1a8'},{c:'5088',h:'#ccf4a8'},{c:'5092',h:'#24d00d'},{c:'5093',h:'#29be9e'},{c:'5094',h:'#099ea2'},{c:'5095',h:'#0d6669'},{c:'5098',h:'#ffaa99'},{c:'5102',h:'#ff9d8b'},{c:'5108',h:'#c34a66'},{c:'5109',h:'#ff2500'},{c:'5111',h:'#8c2a00'},{c:'5117',h:'#4f0012'},{c:'5119',h:'#820042'},{c:'5131',h:'#4b0429'},{c:'5132',h:'#ffac70'},{c:'5134',h:'#ffa57e'},{c:'5133',h:'#ffbe9d'},{c:'5135',h:'#807979'},{c:'5136',h:'#dbd6d4'},{c:'5137',h:'#5c1f40'},{c:'5138',h:'#a61362'},{c:'5139',h:'#940d56'},{c:'5141',h:'#ed0072'},{c:'5142',h:'#ec1561'},{c:'5143',h:'#861215'},{c:'5144',h:'#730d0e'},{c:'5145',h:'#eaeaea'},{c:'5146',h:'#b3baaa'},{c:'5147',h:'#8bd5d0'},{c:'5120',h:'#4b0429'},{c:'5121',h:'#ffac70'},{c:'5122',h:'#ffbe9d'},{c:'5123',h:'#ffa57e'},{c:'5124',h:'#807979'},{c:'5125',h:'#dbd4d3'},{c:'5126',h:'#5c1f40'},{c:'5127',h:'#a61362'},{c:'5128',h:'#940d56'},{c:'5129',h:'#ed0072'},{c:'5130',h:'#ec1561'},{c:'5150',h:'#afafaf'},{c:'5153',h:'#ff0094'},{c:'5154',h:'#ff2ea8'},{c:'5155',h:'#950003'},{c:'5156',h:'#a80013'},{c:'5157',h:'#cabfa6'},{c:'5160',h:'#dad6d6'},{c:'5168',h:'#9ba497'},{c:'5170',h:'#facabe'},{c:'5171',h:'#f1ff8c'},{c:'5172',h:'#ff0e81'},{c:'5173',h:'#ffab66'},{c:'5175',h:'#faffe6'},{c:'5176',h:'#c2c5c4'},{c:'5179',h:'#ffe6f6'},{c:'5180',h:'#a1e8e3'},{c:'5181',h:'#ec34b9'},{c:'5183',h:'#612000'},{c:'5184',h:'#4e2a60'},{c:'5185',h:'#5d3a6e'},{c:'5089',h:'#8bde86'},{c:'8002',h:'#ffe3e7'},{c:'8004',h:'#ffb4a5'},{c:'8005',h:'#bd8a81'},{c:'8011',h:'#ffd4c8'},{c:'8012',h:'#f5cde7'},{c:'8014',h:'#ffc1b6'},{c:'8016',h:'#b86e8f'},{c:'8018',h:'#fd588f'},{c:'8019',h:'#ff2b70'},{c:'8026',h:'#ff94a1'},{c:'8036',h:'#cc015c'},{c:'8003',h:'#ffacb8'},{c:'8006',h:'#ffbc90'},{c:'8010',h:'#ff8cb5'},{c:'8015',h:'#f18a98'},{c:'8020',h:'#bd0537'},{c:'8013',h:'#fee3f1'},{c:'8017',h:'#c89781'},{c:'8031',h:'#876f79'},{c:'8165',h:'#fff9e2'},{c:'5045',h:'#410a8f'},{c:'3008',h:'#9b6364'}],
  crystalNails:[{c:'16004',h:'#ffc7b6'},{c:'16008',h:'#fd94a2'},{c:'16015',h:'#db8cb0'},{c:'16016',h:'#ae746d'},{c:'16017',h:'#a25678'},{c:'16035',h:'#044eb6'},{c:'16055',h:'#2693c7'},{c:'16001',h:'#000000'},{c:'16002',h:'#ffffff'},{c:'16005',h:'#ffa88a'},{c:'16006',h:'#ffb0be'},{c:'16007',h:'#ff0c6a'},{c:'16009',h:'#edabbe'},{c:'16010',h:'#ffb4cc'},{c:'16013',h:'#c26983'},{c:'16014',h:'#ff7eac'},{c:'16018',h:'#ff4f8a'},{c:'16019',h:'#dd0404'},{c:'16020',h:'#950003'},{c:'16021',h:'#940303'},{c:'16022',h:'#cc2b21'},{c:'16023',h:'#700029'},{c:'16024',h:'#862020'},{c:'16025',h:'#ccb4b0'},{c:'16026',h:'#b1a198'},{c:'16027',h:'#fdd4da'},{c:'16028',h:'#baa1b0'},{c:'16029',h:'#80a5a2'},{c:'16031',h:'#acfdff'},{c:'16032',h:'#749390'},{c:'16033',h:'#6f8b8a'},{c:'16034',h:'#09457c'},{c:'16036',h:'#0d58c7'},{c:'16037',h:'#ffa2de'},{c:'16038',h:'#de8191'},{c:'16039',h:'#ff65a1'},{c:'16040',h:'#df7da3'},{c:'16041',h:'#ff54a1'},{c:'16042',h:'#ff2586'},{c:'16043',h:'#ba006a'},{c:'16044',h:'#ff0062'},{c:'16045',h:'#61349a'},{c:'16646',h:'#442073'},{c:'16047',h:'#29124a'},{c:'16048',h:'#1b007b'},{c:'16050',h:'#a6d8ef'},{c:'16051',h:'#0a59d0'},{c:'16052',h:'#5db8e3'},{c:'16053',h:'#127ec3'},{c:'16054',h:'#2ea3dd'},{c:'16056',h:'#2798c2'},{c:'16057',h:'#180a40'},{c:'16058',h:'#0a2867'},{c:'16059',h:'#1670c7'},{c:'16060',h:'#462375'},{c:'16061',h:'#dd9c8f'},{c:'16062',h:'#fec269'},{c:'16063',h:'#faf6c7'},{c:'16064',h:'#ffc431'},{c:'16065',h:'#ffc431'},{c:'16066',h:'#d5ff2f'},{c:'16067',h:'#ff8f58'},{c:'16003',h:'#c60833'},{c:'16011',h:'#f0b3a0'},{c:'16012',h:'#ff8f8f'},{c:'16030',h:'#73edda'},{c:'16069',h:'#ff3f45'},{c:'16070',h:'#fb4a08'},{c:'16071',h:'#ff4e2e'},{c:'16074',h:'#ffbef5'},{c:'16075',h:'#e394d6'},{c:'16076',h:'#da86cc'},{c:'16077',h:'#a661c7'},{c:'16079',h:'#9058ab'},{c:'16084',h:'#f50075'},{c:'16085',h:'#c8f709'},{c:'16091',h:'#467c40'},{c:'16126',h:'#5c1f40'},{c:'16128',h:'#940d56'},{c:'16068',h:'#f49a49'},{c:'16072',h:'#e62d0a'},{c:'16073',h:'#f5abe9'},{c:'16087',h:'#f5f1a8'},{c:'16088',h:'#ccf4a8'},{c:'16090',h:'#abe749'},{c:'16092',h:'#24d00d'},{c:'16093',h:'#29be9e'},{c:'16094',h:'#099ea2'},{c:'16095',h:'#0d6669'},{c:'16096',h:'#084d0a'},{c:'16097',h:'#ebd6d4'},{c:'16098',h:'#ffaa99'},{c:'16099',h:'#ba8e86'},{c:'16100',h:'#f7c8de'},{c:'16101',h:'#ffd3cc'},{c:'16102',h:'#ff9d8b'},{c:'16104',h:'#916761'},{c:'16105',h:'#a3736a'},{c:'16106',h:'#95564a'},{c:'16107',h:'#ae7bc6'},{c:'16108',h:'#c34a66'},{c:'16109',h:'#d55c77'},{c:'16110',h:'#ff2500'},{c:'16111',h:'#8c2a00'},{c:'16112',h:'#dd0000'},{c:'16113',h:'#e30505'},{c:'16114',h:'#ac0a0d'},{c:'16115',h:'#a71f21'},{c:'16116',h:'#950003'},{c:'16117',h:'#4f0012'},{c:'16118',h:'#4f0012'},{c:'16119',h:'#820042'},{c:'16121',h:'#ffac70'},{c:'16122',h:'#ffbe9d'},{c:'16123',h:'#ffa57e'},{c:'16124',h:'#807979'},{c:'16125',h:'#dad0d0'},{c:'16129',h:'#ed0072'},{c:'16131',h:'#861215'},{c:'16132',h:'#730d0e'},{c:'16133',h:'#e7e7e7'},{c:'16134',h:'#b3baaa'},{c:'16135',h:'#8bd5d0'},{c:'16136',h:'#07e3be'},{c:'16137',h:'#0cbfc3'},{c:'16138',h:'#23b18a'},{c:'16139',h:'#785752'},{c:'16140',h:'#595c56'},{c:'16083',h:'#e10d93'},{c:'16142',h:'#200031'},{c:'16170',h:'#facabe'},{c:'16177',h:'#a1c313'},{c:'16180',h:'#a1e8e3'},{c:'16175',h:'#faffe6'},{c:'16148',h:'#d9d9dd'},{c:'16150',h:'#d0a627'},{c:'16156',h:'#a80013'},{c:'16162',h:'#ecb3a7'},{c:'16163',h:'#debcaa'},{c:'16164',h:'#ffd9d0'},{c:'16169',h:'#897a78'},{c:'16176',h:'#bbbdbc'},{c:'16178',h:'#62a331'},{c:'16157',h:'#c9bda2'},{c:'16174',h:'#ffbec3'},{c:'16182',h:'#ac420f'},{c:'16143',h:'#1a0026'},{c:'16144',h:'#1f0341'},{c:'16145',h:'#e3e6e5'},{c:'16147',h:'#ececec'},{c:'16149',h:'#c3a896'},{c:'16153',h:'#ff0094'},{c:'16155',h:'#950003'},{c:'16159',h:'#a3783c'},{c:'16158',h:'#f8f2db'},{c:'16160',h:'#c5c2c0'},{c:'16161',h:'#bfbfc5'},{c:'16166',h:'#99e4d7'},{c:'16167',h:'#91a09f'},{c:'16168',h:'#8ba0a3'},{c:'16172',h:'#ff0e81'},{c:'16173',h:'#ffab66'},{c:'16183',h:'#612000'},{c:'16184',h:'#4e2a60'},{c:'16141',h:'#a363a8'},{c:'16146',h:'#c2c2c2'},{c:'16181',h:'#ec34b9'},{c:'16185',h:'#5d3a6e'},{c:'16186',h:'#cd8f5d'},{c:'16127',h:'#a61362'},{c:'16120',h:'#4b0429'},{c:'16103',h:'#ffc3ae'},{c:'16151',h:'#c7a3ba'},{c:'16152',h:'#cc8f2a'},{c:'17011',h:'#ffebe7'},{c:'17007',h:'#ffdac4'},{c:'17165',h:'#fff9e2'},{c:'17013',h:'#ffecef'}],
  jbl:[{c:'11006',h:'#c62609'},{c:'11023',h:'#ff6a00'},{c:'11041',h:'#ffddb9'},{c:'11072',h:'#5bb8f2'},{c:'11075',h:'#a18bd9'},{c:'11042',h:'#e8bc9d'},{c:'11108',h:'#fbf10e'},{c:'11110',h:'#793a04'},{c:'11122',h:'#e8a27c'},{c:'11127',h:'#d0a1a1'},{c:'11002',h:'#4a091d'},{c:'11003',h:'#570a21'},{c:'11004',h:'#b40000'},{c:'11007',h:'#b31b00'},{c:'11008',h:'#b31b00'},{c:'11009',h:'#d4360c'},{c:'11010',h:'#ff4500'},{c:'11019',h:'#802801'},{c:'11021',h:'#8a0440'},{c:'11022',h:'#be0033'},{c:'11025',h:'#8a0440'},{c:'11026',h:'#b62969'},{c:'11030',h:'#b00303'},{c:'11031',h:'#e30446'},{c:'11034',h:'#fb287b'},{c:'11035',h:'#f57eab'},{c:'11036',h:'#e786ab'},{c:'11037',h:'#fff7de'},{c:'11051',h:'#fe79a6'},{c:'11053',h:'#d586a6'},{c:'11061',h:'#0c0862'},{c:'11062',h:'#0d0987'},{c:'11064',h:'#1a3daa'},{c:'11066',h:'#3180a6'},{c:'11076',h:'#c275bd'},{c:'11078',h:'#bc3bb3'},{c:'11080',h:'#8f3dbd'},{c:'10184',h:'#432588'},{c:'11086',h:'#79e4d5'},{c:'11091',h:'#d8d8d8'},{c:'11092',h:'#fffdfd'},{c:'11094',h:'#e4e2e1'},{c:'11104',h:'#015444'},{c:'11105',h:'#ffcf00'},{c:'11107',h:'#aae75d'},{c:'11109',h:'#802801'},{c:'11133',h:'#c45367'},{c:'11141',h:'#000000'},{c:'11142',h:'#c3ff00'},{c:'11143',h:'#ec3b85'},{c:'11144',h:'#38eb21'},{c:'11145',h:'#cc9d44'},{c:'11148',h:'#b3ab9d'},{c:'11149',h:'#a115a3'},{c:'11154',h:'#724511'},{c:'11155',h:'#c8c2ce'},{c:'11056',h:'#f2dbf6'},{c:'11058',h:'#cbabd9'},{c:'11114',h:'#624934'},{c:'14005',h:'#d4b6d9'},{c:'14008',h:'#eccda5'},{c:'14019',h:'#eccdb0'},{c:'14033',h:'#bfa6c4'},{c:'14076',h:'#d9cadf'},{c:'14089',h:'#ecc2d8'},{c:'14031',h:'#ba99ab'},{c:'14065',h:'#ffb894'},{c:'15122',h:'#d3c793'},{c:'15123',h:'#ca9794'},{c:'15124',h:'#f2c0c1'},{c:'15125',h:'#b0a997'},{c:'15126',h:'#976747'},{c:'15127',h:'#b78362'},{c:'15128',h:'#9e8a07'},{c:'15129',h:'#bab9bd'},{c:'15121',h:'#deb48b'}],
  gelpolish:[{c:'7012',h:'#ab77c3'},{c:'7013',h:'#ff0f45'},{c:'7014',h:'#fd2600'},{c:'7040',h:'#17a1a3'},{c:'7045',h:'#248cb4'},{c:'7046',h:'#1d7799'},{c:'7048',h:'#014ab5'},{c:'7049',h:'#ffbfb4'},{c:'7050',h:'#f59583'},{c:'7057',h:'#9e2944'},{c:'7058',h:'#c60709'},{c:'7059',h:'#b5324f'},{c:'7060',h:'#a24a5d'},{c:'7061',h:'#6e8685'},{c:'7062',h:'#dedea6'},{c:'7075',h:'#ffcf53'},{c:'7076',h:'#deab26'},{c:'7077',h:'#cba640'},{c:'7078',h:'#b18f2e'},{c:'7079',h:'#aba185'},{c:'7081',h:'#1dff01'},{c:'7083',h:'#93b40c'},{c:'7085',h:'#98a387'},{c:'7100',h:'#e64500'},{c:'7101',h:'#dd3211'},{c:'7107',h:'#ba1b1b'},{c:'7108',h:'#ac0505'},{c:'7110',h:'#b3ffe4'},{c:'7111',h:'#94c28b'},{c:'7114',h:'#2485d8'},{c:'7115',h:'#5798b8'},{c:'7124',h:'#c67878'},{c:'7116',h:'#6e8685'},{c:'7117',h:'#699d9a'},{c:'7118',h:'#2585d8'},{c:'7119',h:'#5c4ff1'},{c:'7120',h:'#1f0061'},{c:'7121',h:'#efccb8'},{c:'7122',h:'#facabe'},{c:'7123',h:'#ffb4b4'},{c:'7139',h:'#806059'},{c:'7140',h:'#504160'},{c:'7143',h:'#866d94'},{c:'7145',h:'#34e731'},{c:'7146',h:'#1bfd17'},{c:'7147',h:'#2fdd7d'},{c:'7148',h:'#25be12'},{c:'7149',h:'#659d58'},{c:'7150',h:'#2ecc1a'},{c:'7201',h:'#e7cb8f'},{c:'7202',h:'#f2c1c9'},{c:'7154',h:'#0d6669'},{c:'7156',h:'#003437'},{c:'7161',h:'#ff4624'},{c:'7165',h:'#ffccd4'},{c:'7166',h:'#ba9987'},{c:'7167',h:'#f7a5b3'},{c:'7169',h:'#000000'},{c:'7172',h:'#538b45'},{c:'7173',h:'#dda587'},{c:'7199',h:'#c8e5ee'},{c:'7200',h:'#f8c5dc'},{c:'7203',h:'#4fb0f9'},{c:'7217',h:'#b30035'},{c:'7218',h:'#f1af4e'},{c:'7219',h:'#144d1f'},{c:'7220',h:'#0a2c72'},{c:'7223',h:'#bfc2c1'},{c:'7227',h:'#010f3f'},{c:'7243',h:'#c3958b'},{c:'7263',h:'#c34a66'}],
  my:[{c:'149',h:'#ff4b00'},{c:'102',h:'#000000'},{c:'128',h:'#66bdb6'},{c:'148',h:'#ff5208'},{c:'163',h:'#0d6669'},{c:'172',h:'#0cd0ae'},{c:'182',h:'#121113'},{c:'141',h:'#bfbfbf'},{c:'177',h:'#ac6924'}],
  magk:[{c:'12026',h:'#be2882'},{c:'12158',h:'#fdffac'},{c:'12045',h:'#f4bea8'},{c:'12094',h:'#fefefe'},{c:'12119',h:'#d7c05a'},{c:'12096',h:'#838383'},{c:'12147',h:'#bdb9b9'},{c:'12153',h:'#e3dfdf'},{c:'13001',h:'#e7e4e4'},{c:'13002',h:'#fdd9c7'},{c:'13003',h:'#ebb9a2'},{c:'13000',h:'#ffffff'}],
  crystalGel:[{c:'18023',h:'#577252'},{c:'18026',h:'#785789'}],
  exma:[{c:'2137',h:'#1bd0d4'},{c:'2178',h:'#6f9966'}],
  masglo:[{c:'Tiza',h:'#ffffff'},{c:'Blanco Nácar',h:'#f9f9f9'},{c:'Educada',h:'#e9eff7'},{c:'Liberada',h:'#f7f5f6'},{c:'Nieve',h:'#e5e5eb'},{c:'Natural',h:'#e5dedd'},{c:'Calmada',h:'#eae6ec'},{c:'Ejecutiva',h:'#f1f2f4'},{c:'Prisionera',h:'#e6d4db'},{c:'Exagerada',h:'#c7a6bc'},{c:'Talentosa',h:'#d0b6bd'},{c:'Tierna',h:'#dec7c3'},{c:'Atrevida',h:'#e1cec7'},{c:'Bella',h:'#f8f1ed'},{c:'Francés',h:'#ebcec9'},{c:'Novia',h:'#f6e2ea'},{c:'Regia',h:'#bfa29b'},{c:'Original',h:'#847e7d'},{c:'Visos Plata',h:'#d1d3d2'},{c:'Famosa',h:'#93a0a9'},{c:'Gitana',h:'#8f9092'},{c:'Innovadora',h:'#c3becc'},{c:'Metódica',h:'#ca9e9f'},{c:'Granizado',h:'#a98565'},{c:'Glamorosa',h:'#8e7a5d'},{c:'Artesana',h:'#eab43b'},{c:'Bailadora',h:'#f0d000'},{c:'Trascendental',h:'#e9e086'},{c:'Astuta',h:'#f1de93'},{c:'Generosa',h:'#fcf6d5'},{c:'Eléctrica',h:'#7ab929'},{c:'Abrumadora',h:'#384134'},{c:'Activista',h:'#84a17a'},{c:'Fresca',h:'#9abdac'},{c:'Morronga',h:'#aedbdd'},{c:'Inspiradora',h:'#b6ccc3'},{c:'Imparable',h:'#90cabc'},{c:'Adorable',h:'#a6c0b7'},{c:'Indomable',h:'#55a7b1'},{c:'Luchadora',h:'#61ba9c'},{c:'Entretenida',h:'#008984'},{c:'Marinera',h:'#0d8494'},{c:'Auténtica',h:'#2d4a5f'},{c:'Encantadora',h:'#3b4e6c'},{c:'Atractiva',h:'#1a377e'},{c:'Casquivana',h:'#296fb6'},{c:'Cool',h:'#005fab'},{c:'Burlona',h:'#13a6b6'},{c:'Tranquila',h:'#91d3eb'},{c:'Tremenda',h:'#9ed5db'},{c:'Bendecida',h:'#d1dce6'},{c:'Solidaria',h:'#d3e0ea'},{c:'Controladora',h:'#c5c4e4'},{c:'Tóxica',h:'#b7b7dc'},{c:'Soltera',h:'#c2bcd4'},{c:'Amante',h:'#a498be'},{c:'Consentida',h:'#8175ae'},{c:'Extraordinaria',h:'#a062a5'},{c:'Silenciosa',h:'#bb8ec0'},{c:'Exótica',h:'#a22b87'},{c:'Vanguardista',h:'#7c6d95'},{c:'Tirana',h:'#462a3e'},{c:'Inquieta',h:'#454b99'},{c:'Arriesgada',h:'#611e57'},{c:'Querendona',h:'#5c2140'},{c:'Revolucionaria',h:'#60103b'},{c:'Malvada',h:'#801d3d'},{c:'Amistosa',h:'#ae1064'},{c:'Chic',h:'#9b1f49'},{c:'Sexy',h:'#e60060'},{c:'Campeona',h:'#e51a60'},{c:'Fanática',h:'#e95586'},{c:'Emocional',h:'#eb68a3'},{c:'Emprendedora',h:'#e16c8d'},{c:'Bombón',h:'#f4a5a4'},{c:'Visos Rosa',h:'#ecc5d1'},{c:'Dinámica',h:'#ae4593'},{c:'Estupenda',h:'#cd7cb2'},{c:'Amigable',h:'#e56aa3'},{c:'Actual',h:'#cc6492'},{c:'Imponente',h:'#df8ab9'},{c:'Razonable',h:'#eab3cc'},{c:'Candidata',h:'#eda5c9'},{c:'Juguetona',h:'#f1b2d1'},{c:'Ilusión',h:'#e4bad0'},{c:'Rebelde',h:'#f8ccdc'},{c:'Mimada',h:'#eaacc5'},{c:'Perfeccionista',h:'#efd2e7'},{c:'Recatada',h:'#dacbe2'},{c:'Provocadora',h:'#c4a7bc'},{c:'Virginal',h:'#a68b92'},{c:'Quisquillosa',h:'#96635f'},{c:'Neurótica',h:'#74504e'},{c:'Cómica',h:'#c66e7e'},{c:'Presumida',h:'#b34c5a'},{c:'Expresiva',h:'#88413d'},{c:'Humana',h:'#b38f85'},{c:'Sofisticada',h:'#c7a9a6'},{c:'Intrigante',h:'#ab7d7c'},{c:'Idealista',h:'#bd8c80'},{c:'Matrimonio',h:'#c6b7b6'},{c:'Compulsiva',h:'#dcbaa8'},{c:'Fiera',h:'#d0aa8e'},{c:'Primera Dama',h:'#b2a097'},{c:'Paciente',h:'#b99699'},{c:'Refinada',h:'#bda2b3'},{c:'Nativa',h:'#ae9d98'},{c:'Materialista',h:'#63535a'},{c:'Empática',h:'#36231b'},{c:'Intuitiva',h:'#825247'},{c:'Diva',h:'#e39777'},{c:'Dominante',h:'#dfb6ae'},{c:'Amable',h:'#f4a5a6'},{c:'Zángana',h:'#ec6e22'},{c:'Buscona',h:'#f3976c'},{c:'Provocativa',h:'#ed6b7d'},{c:'Fufurufa',h:'#ce1619'},{c:'Conectada',h:'#e33333'},{c:'Orgullosa',h:'#911117'},{c:'Distinguida',h:'#d3143c'},{c:'Farandulera',h:'#c01923'},{c:'Linda',h:'#b3163d'},{c:'Fiesta',h:'#a61923'},{c:'Profesional',h:'#89162c'},{c:'Torera',h:'#720d22'},{c:'Mágica',h:'#6a1b27'},{c:'Lujuriosa',h:'#5d0b23'},{c:'Ausente',h:'#5d1f29'},{c:'Insinuante',h:'#4e1421'},{c:'Golosa',h:'#5f0e2a'},{c:'Gomela',h:'#430516'},{c:'Sangre Toro',h:'#25161a'},{c:'Negro',h:'#1d1d1b'},{c:'Glaseado',h:'#b6c6ca'},{c:'Fascinante',h:'#dae0dd'}],
};
const NOMBRE_LINEA_ESMALTE={winColor:'WinColor',crystalNails:'Crystal Nails',jbl:'JBL',gelpolish:'Gelpolish',my:'M&Y',magk:'Magk',crystalGel:'Crystal Gel',exma:'Exma',masglo:'Masglo Tradicional'};
function cargarEsmaltes(linea){
  const lista=ESMALTES[linea]||[];
  let n=0;
  lista.forEach(e=>{
    if(coloresProd.some(c=>(c.name||'').toLowerCase()===String(e.c).toLowerCase()))return;
    coloresProd.push({name:String(e.c),hex:e.h,auto:false,stock:1});
    n++;
  });
  renderColoresElegidos();
  if(typeof showToast==='function')showToast('Se agregaron '+n+' tonos de '+(NOMBRE_LINEA_ESMALTE[linea]||linea)+' 🌸',n?'success':'error');
}
function renombrarColorProd(i,val){
  if(!coloresProd[i])return;
  const c=coloresProd[i];
  c.name=val;
  // Si el color está en gris por defecto (o fue puesto automático), dedúcelo del nombre
  const esGris=['#cccccc','#dddddd',''].includes((c.hex||'').toLowerCase());
  if(esGris||c.auto){
    const auto=tonoPielAuto(val)||getColorHex(val);
    if(auto){c.hex=auto;c.auto=true;const sw=document.querySelector('#colores-elegidos [data-sw="'+i+'"]');if(sw)sw.value=hexValido(auto);}
  }
  syncColorsHidden();
}
// Devuelve un hex válido de 6 dígitos para el selector (los degradados caen a un gris)
function hexValido(h){h=String(h||'');return /^#[0-9a-fA-F]{6}$/.test(h)?h:'#cccccc';}
// Cuando tocas el selector y eliges un color exacto para ese tono (manda sobre el automático)
function setColorHex(i,hex){if(coloresProd[i]){coloresProd[i].hex=hex;coloresProd[i].auto=false;const sw=document.querySelector('#colores-elegidos [data-sw="'+i+'"]');if(sw)sw.value=hex;}}
function syncColorsHidden(){const h=g('f-colors');if(h)h.value=coloresProd.map(c=>c.name).filter(Boolean).join(', ');}

// ══ TAMAÑOS CON PRECIO (ej: 10 ml / 15 ml, el precio cambia) ══
let tamanosProd=[]; // [{t:'10 ml', p:25000}]
function renderTamanos(){
  const cont=g('tamanos-elegidos');if(!cont)return;
  cont.innerHTML=tamanosProd.map((t,i)=>`<div style="display:flex;align-items:center;gap:8px">
    <input value="${String(t.t||'').replace(/"/g,'&quot;')}" oninput="setTamano(${i},'t',this.value)" placeholder="Tamaño (ej: 15 ml)" style="flex:1;border:1px solid var(--border);padding:8px 10px;font-size:13px;border-radius:4px;font-family:var(--sans)">
    <div style="display:flex;align-items:center;gap:4px"><span style="font-size:12px;color:var(--gray)">$</span><input type="number" value="${t.p||''}" oninput="setTamano(${i},'p',this.value)" placeholder="Precio" style="width:110px;border:1px solid var(--border);padding:8px 10px;font-size:13px;border-radius:4px;font-family:var(--sans)"></div>
    <button type="button" class="act-btn danger" onclick="quitarTamano(${i})" title="Quitar">✕</button></div>`).join('');
}
function agregarTamano(){tamanosProd.push({t:'',p:''});renderTamanos();}
function quitarTamano(i){tamanosProd.splice(i,1);renderTamanos();}
function setTamano(i,campo,val){if(tamanosProd[i])tamanosProd[i][campo]=val;}

// ══ TIPO DE PRODUCTO (adapta el formulario) ══
function onTipoProducto(){
  const tipo=g('f-tipo')?g('f-tipo').value:'Único';
  const hint=g('tipo-hint');
  const cajaL=g('caja-lissia'), cajaE=g('caja-esmaltes');
  const msg={
    'Tintes':'💇 Abajo tienes el cargador de tonos Lissia (con / sin amoníaco).',
    'Esmaltes':'💅 Abajo tienes el cargador de esmaltes por línea (WinColor, Crystal Nails, JBL…).',
    'Único':'',
    'Otro':''
  }[tipo]||'';
  if(hint){ hint.textContent=msg; hint.style.display=msg?'block':'none'; }
  // Resaltar el cargador según el tipo (siguen disponibles para todos)
  if(cajaL){ cajaL.style.boxShadow=(tipo==='Tintes')?'0 0 0 2px #b5516a':'none'; }
  if(cajaE){ cajaE.style.boxShadow=(tipo==='Esmaltes')?'0 0 0 2px #2b6cb0':'none'; }
}
function renderColoresElegidos(){
  const cont=g('colores-elegidos');if(!cont)return;
  cont.innerHTML=coloresProd.map((c,i)=>`<div style="display:flex;align-items:center;gap:8px"><input type="color" data-sw="${i}" value="${hexValido(c.hex)}" oninput="setColorHex(${i},this.value)" title="Tocar para elegir el color exacto de este tono" style="width:34px;height:34px;min-width:34px;padding:0;border:1px solid rgba(0,0,0,.2);border-radius:6px;cursor:pointer;background:none"><input value="${(c.name||'').replace(/"/g,'&quot;')}" oninput="renombrarColorProd(${i},this.value)" placeholder="Nombre (ej: 01 Light, Marfil, Tono ${i+1})" style="flex:1;min-width:0;border:1px solid var(--border);padding:8px 10px;font-size:13px;border-radius:4px;font-family:var(--sans)"><input type="number" min="0" value="${(c.stock===null||c.stock===undefined||c.stock==='')?'':c.stock}" oninput="setColorStock(${i},this.value)" placeholder="Stock" title="Unidades de este color. Vacío = sin control. 0 = sale AGOTADO en la tienda." style="width:70px;min-width:70px;border:1px solid var(--border);padding:8px 8px;font-size:13px;border-radius:4px;font-family:var(--sans)"><button type="button" class="act-btn danger" onclick="quitarColorProd(${i})" title="Quitar">✕</button></div>`).join('');
  syncColorsHidden();
}
function setColorStock(i,val){
  if(!coloresProd[i])return;
  const v=String(val).trim();
  coloresProd[i].stock=(v==='')?undefined:Math.max(0,parseInt(v)||0);
}
// Toma el texto pegado del proveedor y lo organiza: un dato limpio por línea, sin basura ni repetidos.
function organizarFicha(){
  const ta=g('f-ficha'); if(!ta)return;
  let t=(ta.value||'').replace(/\r/g,'\n');
  if(!t.trim()){showToast('Pega primero la info del producto en la ficha','error');return;}
  // Cortar por saltos de línea, viñetas y separadores comunes
  const parts=t.split(/\n+|\s*[•·▪◦‣]\s*|\s+\|\s+|\s{3,}/);
  const seen=new Set(); const out=[];
  parts.forEach(l=>{
    l=l.replace(/^[\s\-\*•·–—]+/,'').replace(/\s+/g,' ').trim();
    if(l.length<2)return;
    // Descartar líneas de ruido típicas de páginas (botones, envíos, etc.)
    if(/^(agregar al carrito|comprar|a[ñn]adir|compartir|inicio|men[uú]|buscar)$/i.test(l))return;
    l=l.charAt(0).toUpperCase()+l.slice(1);
    const k=l.toLowerCase();
    if(!seen.has(k)){seen.add(k);out.push(l);}
  });
  ta.value=out.join('\n');
  showToast('Ficha organizada ✓ ('+out.length+' datos)','success');
}
// Pega la info del proveedor en la ficha y la IA llena los campos del formulario
async function autollenarConIA(){
  const ta=g('f-ficha');
  const texto=(ta?.value||'').trim();
  if(!texto){showToast('Pega primero la info del producto en la ficha','error');return;}
  const btn=g('btn-autollenar');
  const orig=btn?btn.textContent:'';
  if(btn){btn.disabled=true;btn.textContent='Analizando…';}
  try{
    const categorias=g('f-cat')?[...g('f-cat').options].map(o=>o.value).filter(Boolean):[];
    const subcats=(typeof subcategorias!=='undefined'&&Array.isArray(subcategorias))?subcategorias:[];
    const res=await fetchAdmin('/api/organizar-producto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({texto,categorias,subcategorias:subcats})});
    const d=await res.json();
    if(d.error)throw new Error(d.error);
    const setIf=(id,val)=>{const el=g(id);if(el&&val!=null&&String(val).trim()!=='')el.value=val;};
    setIf('f-name',d.nombre);
    setIf('f-brand',d.marca);
    setIf('f-sku',d.sku);
    if(d.precio&&Number(d.precio)>0&&g('f-price'))g('f-price').value=Math.round(Number(d.precio));
    setIf('f-tamano',d.tamano);
    setIf('f-desc',d.descripcion);
    if(d.ficha)g('f-ficha').value=d.ficha;
    // Categoría (si coincide con una opción del select)
    if(d.categoria&&g('f-cat')){const opt=[...g('f-cat').options].find(o=>o.value.toLowerCase()===String(d.categoria).toLowerCase());if(opt)g('f-cat').value=opt.value;}
    // Subcategoría (si coincide con una opción del select)
    if(d.subcategoria&&g('f-subcat')){const opt=[...g('f-subcat').options].find(o=>o.value.toLowerCase()===String(d.subcategoria).toLowerCase());if(opt)g('f-subcat').value=opt.value;}
    // Colores sugeridos → se agregan a la paleta elegida
    if(Array.isArray(d.colores)&&d.colores.length){
      d.colores.forEach(nm=>{
        nm=String(nm||'').trim(); if(!nm)return;
        const pal=PALETA_COLORES.find(c=>c.n.toLowerCase()===nm.toLowerCase());
        const hex=pal?pal.h:(getColorHex(nm)||tonoPielAuto(nm)||'#dddddd');
        if(!coloresProd.some(c=>(c.name||'').toLowerCase()===nm.toLowerCase()))coloresProd.push({name:nm,hex,stock:1});
      });
      renderColoresElegidos();
    }
    showToast('✓ Campos llenados con IA. Revísalos antes de guardar.','success');
  }catch(e){showToast('No se pudo autollenar: '+(e.message||'error'),'error');console.error(e);}
  if(btn){btn.disabled=false;btn.textContent=orig;}
}
function cargarColoresProd(p){
  coloresProd=[];
  if(p && Array.isArray(p.coloresLista) && p.coloresLista.length){
    coloresProd=p.coloresLista.map(c=>{const sg=['#cccccc','#dddddd',''].includes((c.hex||'').toLowerCase());const h=sg?(getColorHex(c.name)||tonoPielAuto(c.name)||'#dddddd'):c.hex;return {name:c.name||'',hex:h,auto:sg,stock:c.stock};});
  }else if(p && p.colors){
    coloresProd=p.colors.split(',').map(s=>s.trim()).filter(Boolean).map(nm=>{const h=getColorHex(nm)||tonoPielAuto(nm)||'#dddddd';return {name:nm,hex:h,auto:!getColorHex(nm)};});
  }
  renderColoresElegidos();
}
function openModal(id){
  editId=id||null;currentImg=null;photoMode='file';
  g('am-title').textContent=id?'Editar producto':'Agregar producto';
  g('file-preview').style.display='none';g('url-preview').style.display='none';g('url-input').value='';
  // Emoji grid
  g('emoji-grid').innerHTML=EMOJIS_LIST.map(e=>`<div class="emoji-opt${selEmoji===e?' sel':''}" onclick="selEmoji='${e}';document.querySelectorAll('.emoji-opt').forEach(x=>x.classList.remove('sel'));this.classList.add('sel')">${e}</div>`).join('');
  if(id){
    const p=products.find(x=>x.id===id);
    g('f-name').value=p.name;g('f-sku').value=p.sku||'';g('f-cat').value=p.cat;
    g('f-badge').value=p.badge||'';g('f-price').value=p.price;
    g('f-stars').value=p.stars;g('f-desc').value=p.desc||'';g('f-colors').value=p.colors||'';
    g('f-brand').value=p.brand||'';
    // Subcategoría: asegurar que la del producto exista como opción y quede seleccionada (así NO se borra al guardar)
    if(g('f-subcat')){const sel=g('f-subcat');let match=Array.from(sel.options).find(o=>o.value.toLowerCase()===String(p.subcat||'').toLowerCase());if(p.subcat&&!match){const o=document.createElement('option');o.value=p.subcat;o.textContent=p.subcat;sel.appendChild(o);match=o;}sel.value=match?match.value:'';}
    if(g('f-stock'))g('f-stock').value=p.stock||'disponible';if(g('f-cantidad'))g('f-cantidad').value=(p.cantidad===null||p.cantidad===undefined)?'':p.cantidad;if(g('f-destacado'))g('f-destacado').checked=p.destacado||false;selEmoji=p.emoji;
    if(p.img){currentImg=p.img;if(p.img.startsWith('http')){g('url-input').value=p.img;g('url-preview').src=p.img;g('url-preview').style.display='block';switchPhotoTab('url',document.querySelectorAll('.photo-tab')[1])}else{g('file-preview').src=p.img;g('file-preview').style.display='block'}}
    if(g('f-imgs-extra'))g('f-imgs-extra').value=(p.imgs&&p.imgs.length>1)?p.imgs.slice(1).join('\n'):'';
  }else{
    ['f-name','f-sku','f-price','f-desc','f-colors','f-brand'].forEach(id=>g(id).value='');if(g('f-subcat'))g('f-subcat').value='';if(g('f-stock'))g('f-stock').value='disponible';if(g('f-cantidad'))g('f-cantidad').value='';if(g('f-imgs-extra'))g('f-imgs-extra').value='';if(g('f-destacado'))g('f-destacado').checked=false;
    g('f-badge').value='';selEmoji='✨';
  }
  // Colores (paleta), tamaño y ficha técnica
  renderPaleta();
  const _pe=id?products.find(x=>x.id===id):null;
  cargarColoresProd(_pe);
  tamanosProd=(_pe&&Array.isArray(_pe.tamanos))?_pe.tamanos.map(t=>({t:t.t||'',p:t.p||''})):[];
  renderTamanos();
  if(g('f-tamano-label'))g('f-tamano-label').value=_pe?.tamanoLabel||'';
  if(g('f-tipo')){g('f-tipo').value=_pe?.tipo||'Único';onTipoProducto();}
  if(g('f-tamano'))g('f-tamano').value=_pe?.tamano||'';
  if(g('f-ficha'))g('f-ficha').value=_pe?.ficha||'';
  g('am-overlay').classList.add('open');
  switchProdTab('manual');
}
function closeModal(){g('am-overlay').classList.remove('open')}
function switchPhotoTab(mode,btn){
  photoMode=mode;
  document.querySelectorAll('.photo-tab').forEach(t=>t.classList.remove('active'));
  btn.classList.add('active');
  ['file','url','emoji'].forEach(m=>g('photo-'+m).style.display=m===mode?'block':'none');
}

function previewUrl(url){const el=g('url-preview');el.onerror=()=>{if(url&&/^https?:\/\//.test(url)){el.style.display='none';showToast('⚠️ La foto no cargó, revisa el enlace','error');}};el.src=url;el.style.display=url?'block':'none'}
// Sube una imagen (data URL) a Firebase Storage y devuelve el enlace de descarga.
// Así la foto NO queda pesada dentro de la base de datos, solo se guarda su enlace.
function esGif(file){ return !!(file && /image\/gif/i.test(file.type||'')); }
// Sube el archivo TAL CUAL (sin convertirlo a JPG). Se usa para GIF animados.
function subirArchivoAStorage(file, carpeta){
  if(typeof firebase==='undefined' || !firebase.storage) return Promise.reject(new Error('Storage no disponible'));
  const ext=((file.name||'').split('.').pop()||'gif').toLowerCase().replace(/[^a-z0-9]/g,'')||'gif';
  const nombre=(carpeta||'imagenes')+'/'+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+ext;
  const ref=firebase.storage().ref().child(nombre);
  return ref.put(file,{contentType:file.type||'image/gif'}).then(()=>ref.getDownloadURL());
}
function avisoPesoGif(file){
  if(file.size>8*1024*1024){ showToast('Ese GIF pesa más de 8 MB. Usa uno más liviano para que la tienda no se ponga lenta.','error'); return false; }
  if(file.size>3*1024*1024) showToast('El GIF pesa '+(file.size/1048576).toFixed(1)+' MB; se subirá, pero entre más liviano, más rápido carga.','success');
  return true;
}
function subirImagenAStorage(b64, carpeta){
  if(typeof firebase==='undefined' || !firebase.storage) return Promise.reject(new Error('Storage no disponible'));
  return fetch(b64).then(r=>r.blob()).then(blob=>{
    const tipo=blob.type||'image/jpeg';
    const ext=(tipo.split('/')[1]||'jpg').replace('jpeg','jpg').replace('+xml','').replace('svg','png');
    const nombre=(carpeta||'imagenes')+'/'+Date.now()+'_'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const ref=firebase.storage().ref().child(nombre);
    return ref.put(blob,{contentType:tipo}).then(()=>ref.getDownloadURL());
  });
}
function handleFile(input){
  const file=input.files[0];if(!file)return;
  const prev=g('file-preview');
  comprimirImagen(file).then(b64=>{
    if(!b64){showToast('No se pudo procesar la imagen','error');return}
    // Vista previa inmediata
    if(prev){prev.src=b64;prev.style.display='block';}
    currentImg=b64; // respaldo por si Storage falla
    showToast('Subiendo imagen…','success');
    subirImagenAStorage(b64,'productos').then(url=>{
      currentImg=url;            // se guarda el ENLACE (liviano), no el base64
      if(prev)prev.src=url;
      showToast('Imagen lista ✓','success');
    }).catch(e=>{
      // Si Storage falla, se queda el base64 para no bloquear la carga del producto
      showToast('No se pudo subir a Storage; se guardó la imagen de todas formas','error');
    });
  });
}

async function generarDescripcionIA(){
  const name=g('f-name').value.trim(),cat=g('f-cat').value;
  if(!name){showToast('Primero escribe el nombre del producto','error');return}
  const btn=g('btn-ia-desc');
  btn.disabled=true;btn.textContent='Generando...';
  try{
    const res=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombre:name,categoria:cat})});
    const data=await res.json();
    if(data.error)throw new Error(data.error);
    g('f-desc').value=data.descripcion;
    showToast('Descripción generada ✓','success');
  }catch(e){showToast('Error al generar descripción','error')}
  btn.disabled=false;btn.textContent='✨ Generar descripción con IA';
}

async function saveProduct(){
  const name=g('f-name').value.trim(),price=parseInt(g('f-price').value);
  if(!name||!price){showToast('Completa nombre y precio','error');return}
  let finalImg=photoMode==='url'?g('url-input').value.trim():photoMode==='file'?currentImg:null;
  const _cantRaw=g('f-cantidad')?g('f-cantidad').value.trim():'';
  // Unidades en stock: obligatorio
  if(_cantRaw===''){showToast('Pon las unidades en stock (campo obligatorio)','error');if(g('f-cantidad'))g('f-cantidad').focus();return}
  const cantidad=Math.max(0,parseInt(_cantRaw)||0);
  // Galería: foto principal + fotos extra (una URL por línea)
  const extra=(g('f-imgs-extra')?g('f-imgs-extra').value:'').split(/[\n|]+/).map(s=>s.trim()).filter(Boolean);
  // Si no hay foto principal pero sí hay "más fotos", usa la primera como portada
  if(!finalImg && extra.length) finalImg=extra[0];
  const imgs=[...new Set([finalImg,...extra].filter(Boolean))];
  // Colores estructurados (paleta + nombre), tamaño y ficha técnica
  const coloresLista=coloresProd.map(c=>{const o={name:(c.name||'').trim(),hex:c.hex};if(typeof c.stock==='number')o.stock=c.stock;return o;}).filter(c=>c.name);
  const colorsStr=coloresLista.map(c=>c.name).join(', ')||null;
  const tamano=(g('f-tamano')?.value||'').trim()||null;
  const ficha=(g('f-ficha')?.value||'').trim()||null;
  const tipo=g('f-tipo')?.value||'Único';
  const tamanos=tamanosProd.map(t=>({t:String(t.t||'').trim(),p:Math.max(0,parseInt(t.p)||0)})).filter(t=>t.t&&t.p>0);
  const tamanoLabel=(g('f-tamano-label')?.value||'').trim()||null;
  const d={id:editId||nextId++,name,sku:g('f-sku').value.trim(),brand:g('f-brand').value.trim()||null,cat:g('f-cat').value,subcat:g('f-subcat')?.value||null,price,oldPrice:null,img:finalImg||null,imgs:imgs.length?imgs:null,emoji:selEmoji,badge:g('f-badge').value||null,stock:g('f-stock')?.value||'disponible',cantidad,destacado:g('f-destacado')?.checked||false,stars:g('f-stars').value,desc:g('f-desc').value.trim(),colors:colorsStr,coloresLista:coloresLista.length?coloresLista:null,tipo,tamanos:tamanos.length?tamanos:null,tamanoLabel,tamano,ficha,oculto:editId?((products.find(x=>x.id===editId)||{}).oculto||false):false,vtex:editId?((products.find(x=>x.id===editId)||{}).vtex||null):null,textos:editId?((products.find(x=>x.id===editId)||{}).textos||null):null};
  if(editId){const i=products.findIndex(x=>x.id===editId);products[i]=d;showToast('Producto actualizado ✓','success')}
  else{products.push(d);showToast('Producto agregado ✓','success')}
  renderAdminTable();renderStoreGrid(currentCat);updateDash();closeModal();
  await guardarProductoFirebase(d);
  enviarACatalogoSheet(d);
}

// Pone 3 unidades de stock a TODOS los productos (una sola vez, para iniciar)
async function inicializarStockTodos(){
  if(!products.length){showToast('No hay productos','error');return}
  if(!confirm('Esto le pondrá 3 unidades de stock a los '+products.length+' productos. ¿Continuar?'))return;
  showToast('Guardando stock...','success');
  let ok=0;
  for(const p of products){
    p.cantidad=3;
    if(p.stock==='agotado')p.stock='disponible';
    try{ await guardarProductoFirebase(p); ok++; }catch(e){}
  }
  renderAdminTable();renderStoreGrid(currentCat);updateDash();
  showToast('✓ '+ok+' productos con 3 unidades','success');
}

// Sube (o baja) un % a TODOS los precios. El % se lee de la casilla #pct-precios.
// Confirmación por doble toque (funciona en celular, sin ventanas emergentes).
// Redondea al 100 más cercano. Si el producto tiene precio tachado (oldPrice), lo ajusta igual.
var _pctConfirm=false, _pctTimer=null;
// Marca/desmarca todas las casillas de la tabla
function toggleSelTodos(master){document.querySelectorAll('.sel-prod').forEach(c=>{c.checked=master.checked;});}
// Devuelve los productos marcados; si no hay ninguno marcado, devuelve TODOS
function productosObjetivoPrecios(){
  const sel=Array.from(document.querySelectorAll('.sel-prod:checked')).map(c=>String(c.value));
  if(!sel.length)return {lista:products.slice(), todos:true};
  return {lista:products.filter(p=>sel.includes(String(p.id))), todos:false};
}
async function subirPreciosTodos(){
  if(!products.length){showToast('No hay productos','error');return}
  const inp=g('pct-precios');
  const pct=parseFloat(String(inp?inp.value:'6').replace(',','.'));
  if(isNaN(pct)||pct===0){showToast('Escribe un porcentaje válido','error');return}
  const btn=g('btn-subir-precios');
  const factor=1+pct/100;
  const r100=n=>Math.max(0,Math.round(n*factor/100)*100);
  const {lista,todos}=productosObjetivoPrecios();
  if(!lista.length){showToast('No hay productos seleccionados','error');return}
  const cuantos=todos?('TODOS ('+lista.length+')'):(lista.length+' seleccionado'+(lista.length>1?'s':''));
  // Primer toque: pedir confirmación en el mismo botón
  if(!_pctConfirm){
    _pctConfirm=true;
    if(btn){ if(!btn.dataset.orig)btn.dataset.orig=btn.textContent; btn.textContent=`Toca otra vez: ${pct>0?'subir':'bajar'} ${Math.abs(pct)}% a ${cuantos}`; btn.style.background='#8a3a50'; btn.style.color='#fff'; btn.style.borderColor='#8a3a50'; }
    clearTimeout(_pctTimer);
    _pctTimer=setTimeout(()=>{ _pctConfirm=false; if(btn){btn.textContent=btn.dataset.orig||'💲 Subir precios'; btn.style.background=''; btn.style.color=''; btn.style.borderColor='';} },4500);
    return;
  }
  // Segundo toque: aplicar solo a la lista objetivo
  _pctConfirm=false; clearTimeout(_pctTimer);
  if(btn){ btn.textContent=btn.dataset.orig||'💲 Subir precios'; btn.style.background=''; btn.style.color=''; btn.style.borderColor=''; }
  showToast('Actualizando precios...','success');
  let ok=0;
  for(const p of lista){
    if(typeof p.price==='number'&&p.price>0){
      p.price=r100(p.price);
      if(typeof p.oldPrice==='number'&&p.oldPrice>0){ p.oldPrice=r100(p.oldPrice); }
      try{ await guardarProductoFirebase(p); ok++; }catch(e){}
    }
  }
  limpiarCacheProductos();
  renderAdminTable();renderStoreGrid(currentCat);renderDestacados();updateDash();
  showToast('✓ '+ok+' productos actualizados ('+(pct>0?'+':'')+pct+'%)','success');
}
// Oculta o muestra un producto de la tienda (se queda en el panel)
// Ajuste rápido de precio desde la tabla (sin abrir el producto)
async function actualizarPrecioRapido(id,val){
  const p=products.find(x=>x.id===id);if(!p)return;
  const n=Math.round(Number(String(val).replace(/[^\d]/g,'')));
  if(!n||n<=0){showToast('Precio no válido','error');renderAdminTable();return;}
  if(n===p.price)return;
  p.price=n;
  try{ await guardarProductoFirebase(p); limpiarCacheProductos(); showToast('✓ Precio actualizado: '+fmt(n),'success'); }
  catch(e){ showToast('No se pudo guardar el precio','error'); }
  renderStoreGrid(currentCat);renderDestacados();updateDash();
}
async function toggleOcultoProd(id){
  const p=products.find(x=>x.id===id);if(!p)return;
  p.oculto=!p.oculto;
  try{ await guardarProductoFirebase(p); limpiarCacheProductos(); }catch(e){}
  renderAdminTable();renderStoreGrid(currentCat);renderDestacados();updateDash();
  showToast(p.oculto?('🙈 "'+p.name+'" oculto de la tienda'):('👁️ "'+p.name+'" visible en la tienda'),'success');
}
async function delProd(id){
  if(!confirm('¿Eliminar este producto?'))return;
  products=products.filter(x=>x.id!==id);
  renderAdminTable();renderStoreGrid(currentCat);updateDash();
  showToast('Producto eliminado','error');
  await borrarProductoFirebase(id);
}

// ══ CONTENT ══
function applyContent(){
  const gv=id=>g(id)?.value||'';
  if(g('s-hero-tag'))g('s-hero-tag').textContent=gv('c-tag');
  if(g('s-hero-title'))g('s-hero-title').innerHTML=gv('c-title');
  if(g('s-hero-desc'))g('s-hero-desc').textContent=gv('c-desc');
  if(g('s-hero-btn1'))g('s-hero-btn1').textContent=gv('c-btn1');
  if(g('s-hero-btn2'))g('s-hero-btn2').textContent=gv('c-btn2');
  if(g('s-about-sub'))g('s-about-sub').textContent=gv('c-about-sub');
  if(g('s-about-desc'))g('s-about-desc').textContent=gv('c-about-desc');
  ['1','2','3','4'].forEach(n=>{if(g('s-s'+n+'n'))g('s-s'+n+'n').textContent=gv('c-s'+n+'n');if(g('s-s'+n+'l'))g('s-s'+n+'l').textContent=gv('c-s'+n+'l')});
}

// Pinta el contenido en la TIENDA directo desde los datos de Firebase.
// Solo escribe si el valor viene con contenido: así nunca borra los textos por defecto.
function pintarContenidoTienda(d){
  if(!d)return;
  const set=(id,val,html)=>{const el=g(id);if(el&&val!=null&&String(val).trim()!=='')el[html?'innerHTML':'textContent']=val;};
  set('s-hero-tag',d.tag); set('s-hero-title',d.title,true); set('s-hero-desc',d.desc);
  set('s-hero-btn1',d.btn1); set('s-hero-btn2',d.btn2);
  set('s-about-sub',d.aboutSub); set('s-about-desc',d.aboutDesc);
  ['1','2','3','4'].forEach(n=>{set('s-s'+n+'n',d['s'+n+'n']); set('s-s'+n+'l',d['s'+n+'l']);});
}

function aplicarAboutMedia(url){
  if(!url)return;
  const el=g('about-visual');if(!el)return;
  el.innerHTML=`<img src="${url}" style="width:100%;height:100%;object-fit:cover" onerror="this.parentElement.innerHTML='🌿'">`;
}

let _aboutMediaB64=null;
function comprimirImagen(file, maxWidth=1000, quality=0.7){
  return new Promise(resolve=>{
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      let w=img.width,h=img.height;
      if(w>maxWidth){h=Math.round(h*maxWidth/w);w=maxWidth;}
      const canvas=document.createElement('canvas');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0,w,h);
      // Reducir calidad/tamaño automáticamente hasta que quepa bajo ~700KB (límite seguro Firebase)
      let q=quality;
      let result=canvas.toDataURL('image/jpeg',q);
      const LIMITE=700000; // ~700KB en base64
      let intentos=0;
      while(result.length>LIMITE && intentos<8){
        intentos++;
        if(q>0.35){
          q-=0.12;
        }else{
          // Si bajar calidad no basta, reducir dimensiones
          w=Math.round(w*0.8);h=Math.round(h*0.8);
          canvas.width=w;canvas.height=h;
          ctx.drawImage(img,0,0,w,h);
          q=0.6;
        }
        result=canvas.toDataURL('image/jpeg',q);
      }
      resolve(result);
      URL.revokeObjectURL(url);
    };
    img.onerror=()=>{resolve(null);URL.revokeObjectURL(url);};
    img.src=url;
  });
}

function subirFotoAbout(input){
  const file=input.files[0];if(!file)return;
  comprimirImagen(file).then(async b64=>{
    if(!b64){showToast('No se pudo procesar la imagen','error');return}
    _aboutMediaB64=b64;
    aplicarAboutMedia(b64);
    if(g('c-about-media'))g('c-about-media').value=b64;
    try{
      const d=await fdb.collection('config').doc('contenido').get();
      const existing=d.exists?d.data():{};
      await fdb.collection('config').doc('contenido').set({...existing,aboutMedia:b64});
      showToast('Foto guardada ✓','success');
    }catch(e){showToast('Error: usa una URL de ImgBB','error')}
  });
}
function activarLivePreview(){
  ['c-tag','c-title','c-desc','c-btn1','c-btn2','c-about-sub','c-about-desc','c-s1n','c-s1l','c-s2n','c-s2l','c-s3n','c-s3l','c-s4n','c-s4l'].forEach(id=>{const el=g(id);if(el)el.addEventListener('input',applyContent)});
}

// ══ COLORS ══
var heroSlideTimer=null;
function aplicarHeroMedia(raw){
  if(!raw)return;
  const visual=g('hero-visual');
  if(heroSlideTimer){clearInterval(heroSlideTimer);heroSlideTimer=null;}
  const _od=g('hero-dots'); if(_od) _od.remove();
  window._heroImgs=null;
  visual.style.fontSize='0';
  // ¿Es un video de YouTube?
  const ytMatch=raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n]+)/);
  if(ytMatch){
    const videoId=ytMatch[1].trim();
    visual.innerHTML=`<iframe src="https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}&controls=0" style="position:absolute;inset:0;width:100%;height:100%;border:none;object-fit:cover" allow="autoplay;fullscreen"></iframe>`;
    return;
  }
  // Separar en varias imágenes (una por línea o separadas por |). Las base64 van solas.
  let fotos = raw.trim().startsWith('data:') ? [raw.trim()] : raw.split(/[\n|]+/).map(s=>s.trim()).filter(Boolean);
  // Ancho justo para esta pantalla (en celular baja mucho el peso de los banners)
  const anchoHero=Math.min(2000,Math.ceil((window.innerWidth||1200)*(window.devicePixelRatio||1)/200)*200);
  visual.style.background='linear-gradient(135deg,#f2dde3 0%,#f7e9cd 100%)';
  // Una sola foto → imagen simple con fade-in
  if(fotos.length<=1){
    visual.innerHTML=`<img class="act" ${imgAttrs(fotos[0],anchoHero)} style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .8s ease" onload="this.style.opacity='1'" onerror="if(!imgFallback(this))this.parentElement.innerHTML='<div style=\\'font-size:120px;display:flex;align-items:center;justify-content:center;height:100%\\'>🌸</div>'">`;
    return;
  }
  // Varias fotos → carrusel. Para NO saturar la memoria al abrir (y evitar que el
  // navegador recargue la página en celulares cargados), muestra la 1ª de una y
  // agrega las demás 1.5 s después, ya con la página renderizada.
  // Fondo degradado mientras carga, y la 1ª foto aparece con fundido (no "a pedazos")
  visual.style.background='linear-gradient(135deg,#f2dde3 0%,#f7e9cd 100%)';
  visual.innerHTML=`<img class="act" ${imgAttrs(fotos[0],anchoHero)} fetchpriority="high" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .8s ease" onload="this.style.opacity='1'" onerror="if(!imgFallback(this))this.parentElement.style.background='linear-gradient(135deg,#f2dde3 0%,#f7e9cd 100%)'">`;
  if(heroSlideTimer){clearInterval(heroSlideTimer);heroSlideTimer=null;}
  setTimeout(()=>{
    // Agregar el resto de imágenes (ocultas) para el carrusel
    for(let i=1;i<fotos.length;i++){
      const im=document.createElement('img');
      im.setAttribute('data-osrc',fotos[i]); im.onerror=()=>imgFallback(im);
      im.src=miniatura(fotos[i],anchoHero); im.decoding='async'; im.loading='lazy';
      im.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.2s ease';
      visual.appendChild(im);
    }
    const imgs=visual.querySelectorAll('img');
    if(imgs.length<2)return;
    montarHeroDots(imgs);
  },1500);
}

// Indicadores del carrusel (pastillas con barra de progreso) + deslizar con el dedo
let _heroIdx=0;
const HERO_MS=5000;
function montarHeroDots(imgs){
  const hero=g('inicio'); if(!hero) return;
  window._heroImgs=imgs;
  let dots=g('hero-dots');
  if(!dots){ dots=document.createElement('div'); dots.id='hero-dots'; hero.appendChild(dots); }
  dots.style.setProperty('--hero-ms',HERO_MS+'ms');
  dots.innerHTML=Array.from(imgs).map((_,i)=>`<button type="button" aria-label="Ver imagen ${i+1}" onclick="irHeroSlide(${i})"><span></span></button>`).join('');
  _heroIdx=0;
  irHeroSlide(0);
  if(!hero._swipe){
    hero._swipe=true;
    let x0=null;
    hero.addEventListener('touchstart',e=>{ x0=e.touches[0].clientX; },{passive:true});
    hero.addEventListener('touchend',e=>{
      if(x0===null||!window._heroImgs) return;
      const dx=e.changedTouches[0].clientX-x0; x0=null;
      if(Math.abs(dx)>45) irHeroSlide(_heroIdx+(dx<0?1:-1));
    },{passive:true});
  }
}
function irHeroSlide(n){
  const imgs=window._heroImgs; if(!imgs||!imgs.length) return;
  const prev=imgs[_heroIdx];
  _heroIdx=((n%imgs.length)+imgs.length)%imgs.length;
  const sig=imgs[_heroIdx];
  if(prev!==sig){
    prev.style.opacity='0';
    // la anterior sigue con su zoom mientras se desvanece (sin saltos)
    setTimeout(()=>{ if(prev!==imgs[_heroIdx]) prev.classList.remove('act'); },1300);
  }
  sig.classList.add('act');
  sig.style.opacity='1';
  document.querySelectorAll('#hero-dots button').forEach((b,i)=>{
    b.classList.remove('on');
    if(i===_heroIdx){ void b.offsetWidth; b.classList.add('on'); } // reinicia la barrita
  });
  if(heroSlideTimer) clearInterval(heroSlideTimer);
  heroSlideTimer=setInterval(()=>irHeroSlide(_heroIdx+1),HERO_MS);
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden && window._heroImgs) irHeroSlide(_heroIdx); });

function subirFotoHero(input){
  const file=input.files[0];if(!file)return;
  if(esGif(file)){
    if(!avisoPesoGif(file)) return;
    showToast('Subiendo GIF…','success');
    subirArchivoAStorage(file,'banners').then(async url=>{
      aplicarHeroMedia(url);
      if(g('c-hero-media'))g('c-hero-media').value=url;
      const d=await fdb.collection('config').doc('contenido').get();
      const existing=d.exists?d.data():{};
      await fdb.collection('config').doc('contenido').set({...existing,heroMedia:url});
      showToast('GIF del inicio guardado ✓ (se mueve)','success');
    }).catch(()=>showToast('No se pudo subir el GIF. Intenta de nuevo.','error'));
    return;
  }
  comprimirImagen(file).then(async b64=>{
    aplicarHeroMedia(b64);
    if(g('c-hero-media'))g('c-hero-media').value=b64;
    try{
      const d=await fdb.collection('config').doc('contenido').get();
      const existing=d.exists?d.data():{};
      await fdb.collection('config').doc('contenido').set({...existing,heroMedia:b64});
      showToast('Foto del hero guardada ✓','success');
    }catch(e){showToast('Error: imagen muy grande, usa una URL','error')}
  });
}

// ══ IMÁGENES DE LOS BOTONES DE PAGO (las sube el admin desde el panel) ══
let _botonesPago={};
const BTN_PAGO_FALLBACK={
  mp:{sel:'.ck-btn-mp',txt:'💳 Paga con Mercado Pago · Tarjeta, PSE, Nequi',bg:'#009ee3'},
  addi:{sel:'.ck-btn-addi',txt:'🔵 Paga a cuotas con Addi o PSE',bg:'#1f35ff'},
  siste:{sel:'.ck-btn-siste',txt:'🟢 Paga a cuotas con Sistecrédito',bg:'#39a935'},
  contra:{sel:'.ck-btn-contra',txt:'📲 Pago contra entrega',bg:'var(--primary)'}
};
// Botones de pago con un mismo diseño (tarjetas blancas, ícono del color de cada medio).
// Antes cada imagen tenía un estilo distinto; ahora se ven como un conjunto.
const _icoPago={
  tarjeta:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/></svg>',
  cuotas:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4M8 13.5h2M14 13.5h2M8 17h2"/></svg>',
  plazos:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/></svg>',
  camion:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.5h11v9.5h-11z"/><path d="M13.5 9.5h4l3.5 3.5v3h-7.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>'
};
const PAGO_UI={
  mp:{color:'#009ee3',tinte:'#e5f5fc',titulo:'Mercado Pago',sub:'Tarjeta crédito o débito, PSE o Nequi',tag:'Tarjeta · PSE',ico:'tarjeta'},
  addi:{color:'#1f35ff',tinte:'#eceeff',titulo:'Addi',sub:'Paga a cuotas, o de contado con PSE',tag:'Cuotas',ico:'cuotas'},
  siste:{color:'#2f9a2b',tinte:'#e8f5e7',titulo:'Sistecrédito',sub:'Compra hoy y paga a cuotas',tag:'Cuotas',ico:'plazos'},
  contra:{color:'#b5516a',tinte:'#f9eef1',titulo:'Pago contra entrega',sub:'Pagas en efectivo cuando lo recibes',tag:'Sin tarjeta',ico:'camion'}
};
function aplicarBotonesPago(d){
  for(const k in BTN_PAGO_FALLBACK){
    const f=BTN_PAGO_FALLBACK[k], u=PAGO_UI[k];
    const btn=document.querySelector(f.sel); if(!btn||!u)continue;
    btn.classList.remove('pay-img','pb-min'); btn.classList.add('pay-card');
    btn.style.background=''; btn.style.borderColor='';
    btn.style.setProperty('--pc',u.color); btn.style.setProperty('--pt',u.tinte);
    btn.setAttribute('aria-label',u.titulo+': '+u.sub);
    btn.innerHTML=`<span class="pc-ico">${_icoPago[u.ico]}</span><span class="pc-txt"><span class="pc-tit">${u.titulo}</span><span class="pc-sub">${u.sub}</span></span><span class="pc-tag">${u.tag}</span><span class="pc-arrow" aria-hidden="true">›</span>`;
  }
}
function subirBotonPago(k,input){
  const file=input.files[0];if(!file)return;
  comprimirImagen(file,1000,0.85).then(async b64=>{
    if(!b64){showToast('No se pudo procesar la imagen','error');return}
    _botonesPago[k]=b64;
    renderPreviewBotones(); aplicarBotonesPago(_botonesPago);
    try{
      const d=await fdb.collection('config').doc('botonesPago').get();
      const existing=d.exists?d.data():{};
      await fdb.collection('config').doc('botonesPago').set({...existing,[k]:b64});
      showToast('Botón guardado ✓','success');
    }catch(e){showToast('Imagen muy grande, prueba otra','error')}
  });
}
function quitarBotonPago(k){
  delete _botonesPago[k];
  renderPreviewBotones(); aplicarBotonesPago(_botonesPago);
  fdb.collection('config').doc('botonesPago').set({..._botonesPago}).catch(()=>{});
  showToast('Botón quitado','success');
}
function renderPreviewBotones(){
  for(const k in BTN_PAGO_FALLBACK){
    const img=g('prev-btn-'+k), quit=g('quit-btn-'+k);
    if(img){ if(_botonesPago[k]){img.src=_botonesPago[k];img.style.display='block';} else {img.style.display='none';} }
    if(quit) quit.style.display=_botonesPago[k]?'inline-block':'none';
  }
}
async function cargarBotonesPago(){
  try{
    const d=await fdb.collection('config').doc('botonesPago').get();
    const data=d.exists?d.data():{};
    _botonesPago={...data};
    aplicarBotonesPago(data);
    renderPreviewBotones();
  }catch(e){ console.error('botonesPago:',e); }
}

// ══ MODO NAVIDEÑO (se activa/desactiva desde el panel → Configuración) ══
let _temporada={navidad:false,nieve:true,luces:true};
function reflejarTemporadaPanel(){
  if(g('nav-activo')) g('nav-activo').checked=!!_temporada.navidad;
  if(g('nav-nieve')) g('nav-nieve').checked=_temporada.nieve!==false;
  if(g('nav-luces')) g('nav-luces').checked=_temporada.luces!==false;
  const e=g('nav-estado'); if(e) e.innerHTML=_temporada.navidad?'✅ <b>Activo:</b> los clientes lo están viendo.':'Apagado.';
}
async function cargarTemporada(){
  // En la tienda se aplica de una con lo último guardado en el celular (sin esperar a Firebase)
  if(g('btn-cuenta')){ try{ const c=JSON.parse(localStorage.getItem('ab_temporada')||'null'); if(c){ _temporada={..._temporada,...c}; aplicarTemporada(); } }catch(e){} }
  try{
    const d=await fdb.collection('config').doc('temporada').get();
    _temporada={navidad:false,nieve:true,luces:true,...(d.exists?d.data():{})};
    try{ localStorage.setItem('ab_temporada',JSON.stringify(_temporada)); }catch(e){}
    reflejarTemporadaPanel(); aplicarTemporada();
  }catch(e){ console.error('temporada:',e); }
}
async function guardarTemporada(){
  _temporada={navidad:!!(g('nav-activo')&&g('nav-activo').checked),nieve:!!(g('nav-nieve')&&g('nav-nieve').checked),luces:!!(g('nav-luces')&&g('nav-luces').checked)};
  reflejarTemporadaPanel();
  try{ await fdb.collection('config').doc('temporada').set(_temporada); showToast(_temporada.navidad?'🎄 Modo navideño activado':'Modo navideño apagado','success'); }
  catch(e){ showToast('No se pudo guardar','error'); }
}
function aplicarTemporada(){
  if(!g('btn-cuenta')) return; // solo en la tienda, nunca en el panel
  const on=!!_temporada.navidad;
  ponerNieve(on&&_temporada.nieve!==false);
  ponerLuces(on&&_temporada.luces!==false);
}
function ponerNieve(si){
  let c=g('nieve');
  if(!si){ if(c) c.remove(); return; }
  if(c) return;
  c=document.createElement('div'); c.id='nieve'; c.setAttribute('aria-hidden','true');
  const n=window.innerWidth<700?16:30; let h='';
  for(let i=0;i<n;i++){
    const copo=Math.random()<.35; // algunos copos ❄ y el resto puntitos de nieve
    const t=(copo?11+Math.random()*8:5+Math.random()*6).toFixed(1);
    const dur=(10+Math.random()*9).toFixed(1), del=(-Math.random()*19).toFixed(1);
    const x=(Math.random()*100).toFixed(1), dx=Math.round(Math.random()*70-35);
    h+=`<span class="${copo?'copo':'punto'}" style="left:${x}%;--t:${t}px;--dx:${dx}px;animation-duration:${dur}s;animation-delay:${del}s">${copo?'\u2744\uFE0E':''}</span>`;
  }
  c.innerHTML=h; document.body.appendChild(c);
}
function ponerLuces(si){
  const nav=document.querySelector('nav'); if(!nav) return;
  let l=g('luces-nav');
  if(!si){ if(l) l.remove(); return; }
  if(l) return;
  l=document.createElement('div'); l.id='luces-nav'; l.setAttribute('aria-hidden','true');
  const n=Math.max(12,Math.min(40,Math.round(window.innerWidth/44))); let h='';
  for(let i=0;i<n;i++) h+=`<i style="--i:${i}"></i>`;
  l.innerHTML=h; nav.appendChild(l);
}

// ══ BANNER / PROMOCIÓN (ventana emergente) ══
let _promo={activo:false,imagen:'',enlace:'',boton:'COMPRAR'};
async function cargarPromoBanner(){
  try{
    const d=await fdb.collection('config').doc('promoBanner').get();
    if(d.exists) _promo={..._promo,...d.data()};
    // Reflejar en el panel (si está abierto)
    if(g('promo-activo')) g('promo-activo').checked=!!_promo.activo;
    if(g('promo-enlace')) g('promo-enlace').value=_promo.enlace||'';
    if(g('promo-boton')) g('promo-boton').value=_promo.boton||'';
    const pv=g('prev-promo'); if(pv){ if(_promo.imagen){pv.src=_promo.imagen;pv.style.display='block';}else pv.style.display='none'; }
    const qp=g('quit-promo'); if(qp) qp.style.display=_promo.imagen?'inline-block':'none';
    if(g('promo-link')) g('promo-link').value=/^https?:/i.test(_promo.imagen||'')?_promo.imagen:'';
    // Mostrar en la tienda cada vez que cargue la página
    if(_promo.activo && _promo.imagen && g('promo-modal')){
      setTimeout(mostrarPromoBanner,1200);
    }
  }catch(e){ console.error('promo:',e); }
}
function mostrarPromoBanner(){
  const m=g('promo-modal'); if(!m||!_promo.imagen)return;
  const img=g('promo-img'); if(img)img.src=_promo.imagen;
  const b=g('promo-btn');
  if(b){
    if(_promo.enlace){
      b.style.display='block'; b.textContent=_promo.boton||'COMPRAR';
      b.onclick=()=>{ cerrarPromoBanner();
        const lnk=(_promo.enlace||'').trim();
        if(/^https?:/i.test(lnk)) window.open(lnk,'_blank');
        else{ const el=document.getElementById(lnk.replace('#',''))||document.getElementById('catalogo'); if(el)el.scrollIntoView({behavior:'smooth'}); }
      };
    } else b.style.display='none';
  }
  m.style.display='flex';
}
function cerrarPromoBanner(){ const m=g('promo-modal'); if(m)m.style.display='none'; }
// Panel: subir / quitar / guardar
function subirImagenPromo(input){
  const file=input.files[0]; if(!file)return;
  if(esGif(file)){
    if(!avisoPesoGif(file)) return;
    showToast('Subiendo GIF…','success');
    subirArchivoAStorage(file,'banners').then(async url=>{
      _promo.imagen=url;
      const pv=g('prev-promo'); if(pv){pv.src=url;pv.style.display='block';}
      const qp=g('quit-promo'); if(qp)qp.style.display='inline-block';
      await guardarPromoBanner(true);
      showToast('GIF del banner guardado ✓ (se mueve)','success');
    }).catch(()=>showToast('No se pudo subir el GIF. Intenta de nuevo.','error'));
    return;
  }
  comprimirImagen(file,1000,0.82).then(async b64=>{
    if(!b64){showToast('No se pudo procesar la imagen','error');return}
    _promo.imagen=b64;
    const pv=g('prev-promo'); if(pv){pv.src=b64;pv.style.display='block';}
    const qp=g('quit-promo'); if(qp)qp.style.display='inline-block';
    await guardarPromoBanner(true);
    showToast('Imagen del banner guardada ✓','success');
  });
}
function quitarImagenPromo(){
  _promo.imagen=''; if(g('promo-link')) g('promo-link').value='';
  const pv=g('prev-promo'); if(pv)pv.style.display='none';
  const qp=g('quit-promo'); if(qp)qp.style.display='none';
  guardarPromoBanner(true);
  showToast('Imagen quitada','success');
}
// Usar una imagen o GIF desde un link (el GIF se mueve porque no se convierte)
async function usarLinkPromo(){
  const inp=g('promo-link'); if(!inp) return;
  const url=inp.value.trim();
  if(!url){ return; }
  if(!/^https:\/\//i.test(url)){ showToast('Pega un link que empiece por https://','error'); return; }
  _promo.imagen=url;
  const pv=g('prev-promo'); if(pv){ pv.onerror=()=>showToast('Ese link no abre como imagen. Revisa que sea el link directo (termina en .gif, .jpg o .png).','error'); pv.src=url; pv.style.display='block'; }
  const qp=g('quit-promo'); if(qp)qp.style.display='inline-block';
  await guardarPromoBanner(true);
  showToast('Banner guardado desde el link ✓','success');
}
async function guardarPromoBanner(silencioso){
  if(g('promo-activo')) _promo.activo=g('promo-activo').checked;
  if(g('promo-enlace')) _promo.enlace=g('promo-enlace').value.trim();
  if(g('promo-boton')) _promo.boton=g('promo-boton').value.trim()||'COMPRAR';
  try{
    await fdb.collection('config').doc('promoBanner').set({activo:!!_promo.activo,imagen:_promo.imagen||'',enlace:_promo.enlace||'',boton:_promo.boton||'COMPRAR'});
    if(!silencioso)showToast('Banner guardado ✓','success');
  }catch(e){ showToast('Imagen muy grande, prueba otra','error'); }
}

// ══ PANEL: CUPONES ══
function renderCuponesPanel(){
  const cont=g('cupones-lista'); if(!cont)return;
  if(!cuponesCache.length){ cont.innerHTML='<p style="font-size:12px;color:var(--gray);margin:0">Aún no has creado cupones.</p>'; return; }
  cont.innerHTML=cuponesCache.map((c,i)=>{
    const val=c.tipo==='porcentaje'?(c.valor+'% OFF'):(fmt(Number(c.valor))+' OFF');
    const reglas=[c.minimo?('desde '+fmt(Number(c.minimo))):'', c.vence?('vence '+c.vence):''].filter(Boolean).join(' · ');
    return `<div style="display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid var(--border);border-radius:9px;margin-bottom:7px;flex-wrap:wrap;background:${c.activo?'#fff':'#f6f6f6'}">
      <b style="font-family:monospace;font-size:14px;letter-spacing:.03em">${escHtml(c.codigo)}</b>
      <span style="background:#fde3ec;color:#b5516a;border-radius:6px;padding:2px 9px;font-size:12px;font-weight:700">-${val}</span>
      ${reglas?`<span style="font-size:11px;color:var(--gray)">${reglas}</span>`:''}
      <label style="margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;user-select:none"><input type="checkbox" ${c.activo?'checked':''} onchange="toggleCupon(${i},this.checked)"> Activo</label>
      <button class="act-btn danger" onclick="borrarCupon(${i})" style="padding:4px 9px">🗑️</button>
    </div>`;
  }).join('');
}
function agregarCupon(){
  const codigo=(g('cup-codigo').value||'').trim().toUpperCase().replace(/\s+/g,'');
  const tipo=g('cup-tipo').value;
  const valor=Number(g('cup-valor').value)||0;
  const minimo=Number(g('cup-minimo').value)||0;
  const vence=g('cup-vence').value||'';
  if(!codigo){showToast('Escribe el código del cupón','error');return}
  if(valor<=0){showToast('El valor debe ser mayor a 0','error');return}
  if(tipo==='porcentaje'&&valor>100){showToast('El porcentaje no puede pasar de 100','error');return}
  if(!_cuponesOk){showToast('Aún no se cargan tus cupones. Espera un segundo y vuelve a intentar.','error');cargarCuponesFirebase();return}
  if(cuponesCache.some(c=>(c.codigo||'').toUpperCase()===codigo)){showToast('Ya existe un cupón con ese código','error');return}
  cuponesCache.push({codigo,tipo,valor,minimo,vence,activo:true});
  guardarCupones(); renderCuponesPanel();
  ['cup-codigo','cup-valor','cup-minimo','cup-vence'].forEach(id=>{if(g(id))g(id).value='';});
  showToast('Cupón creado ✓','success');
}
function toggleCupon(i,val){ if(cuponesCache[i]){ cuponesCache[i].activo=val; guardarCupones(); renderCuponesPanel(); } }
function borrarCupon(i){ cuponesCache.splice(i,1); guardarCupones(); renderCuponesPanel(); showToast('Cupón eliminado','success'); }
async function guardarCupones(){ if(!_cuponesOk){ showToast('No se guardó: primero deben cargar tus cupones.','error'); cargarCuponesFirebase(); return; } try{ await fdb.collection('config').doc('cupones').set({lista:cuponesCache}); }catch(e){ showToast('No se pudo guardar el cupón','error'); } }

async function cargarHeroMediaFirebase(){
  try{
    const doc = await fdb.collection('config').doc('heroMedia').get();
    if(doc.exists && doc.data().url){
      const url = doc.data().url;
      if(g('c-hero-media')) g('c-hero-media').value = url;
      aplicarHeroMedia(url);
    }
  }catch(e){ console.error('Error hero media:',e); }
}

function aplicarColores(){
  const c1=g('cfg-color1')?.value||'#b5516a',c2=g('cfg-color2')?.value||'#c9a96e';
  document.documentElement.style.setProperty('--primary',c1);
  document.documentElement.style.setProperty('--gold',c2);
}

// ══ PESTAÑAS MODAL PRODUCTO ══
function switchProdTab(tab){
  g('prod-tab-manual').style.display=tab==='manual'?'block':'none';
  g('prod-tab-link').style.display=tab==='link'?'block':'none';
  g('tab-manual-btn').classList.toggle('active',tab==='manual');
  g('tab-link-btn').classList.toggle('active',tab==='link');
}

// ══ EXTRACCIÓN POR LINK ══
function resetUrlStatus(){const s=g('url-status');s.style.display='none';s.className='url-status'}
async function extraerDesdeUrl(){
  const url=g('f-url').value.trim();
  if(!url.startsWith('http')){showToast('Ingresa un link válido','error');return}
  const status=g('url-status'),btn=g('btn-extract');
  status.style.display='block';status.className='url-status load';status.textContent='🤖 Analizando el link con IA...';
  btn.disabled=true;btn.textContent='Analizando...';
  try{
    const res=await fetchAdmin('/api/generar-descripcion',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nombre:'producto del link: '+url,categoria:g('f-cat').value,modo:'url',url})
    });
    const data=await res.json();
    if(data.error)throw new Error(data.error);
    // Llenar campos automáticamente
    if(data.nombre)g('f-name').value=data.nombre;
    if(data.descripcion)g('f-desc').value=data.descripcion;
    switchProdTab('manual');
    status.className='url-status ok';status.textContent='✅ Información extraída. Revisa y ajusta antes de guardar.';
    showToast('Info extraída con IA ✓','success');
  }catch(e){
    status.className='url-status err';status.textContent='❌ No se pudo analizar el link. Intenta de nuevo.';
  }
  btn.disabled=false;btn.textContent='🤖 Extraer info con IA';
}

// ══ SUBIR EXCEL DIRECTO ══
let excelProductos = [];

function excelFileStatus(msg, tipo) {
  const el = g('excel-file-status');
  el.style.display = 'block'; el.textContent = msg;
  el.style.background = tipo==='ok'?'#eafbf0':tipo==='err'?'#fff0f0':'#eef3fe';
  el.style.color = tipo==='ok'?'#276749':tipo==='err'?'#e53e3e':'#2b6cb0';
}

function leerExcel(input) {
  const file = input.files[0];
  if (!file) return;
  g('excel-filename').textContent = file.name;
  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      // Intentar leer como CSV si es .csv
      if (file.name.endsWith('.csv')) {
        const text = new TextDecoder().decode(e.target.result);
        const lineas = text.split('\n').filter(l=>l.trim());
        // Detectar separador
        const sep = lineas[0].includes('\t') ? '\t' : ',';
        const inicio = lineas[0].toLowerCase().includes('nombre') ? 1 : 0;
        excelProductos = lineas.slice(inicio).filter(l=>l.trim()).map((l,i) => {
          const cols = l.split(sep).map(c=>c.replace(/^"|"$/g,'').trim());
          return {
            id: Date.now()+i,
            name: cols[0]||'', desc: cols[1]||'',
            price: parseInt((cols[3]||cols[2]||'0').replace(/\D/g,''))||0,
            oldPrice: parseInt((cols[2]||'0').replace(/\D/g,''))||null,
            cat: cols[4]||'Cabello', img: cols[5]||null,
            emoji:'🧴', badge:null, stars:'★★★★★'
          };
        }).filter(p=>p.name);
      } else {
        // Leer xlsx con SheetJS
        const XLSX = window.XLSX;
        if (!XLSX) { excelFileStatus('SheetJS no cargado. Usa el formato CSV o pega los datos.','err'); return; }
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, {type:'array'});
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
        const inicio = rows[0] && rows[0][0] && rows[0][0].toString().toLowerCase().includes('nombre') ? 1 : 0;
        excelProductos = rows.slice(inicio).filter(r=>r[0]).map((r,i) => ({
          id: Date.now()+i,
          name: String(r[0]||'').trim(),
          desc: String(r[1]||'').trim(),
          price: parseInt(String(r[2]||'0').replace(/\D/g,''))||0,
          oldPrice: null,
          cat: String(r[3]||'Cabello').trim(),
          img: String(r[4]||'').trim()||null,
          emoji:'🧴', badge:null, stars:'★★★★★'
        })).filter(p=>p.name);
      }
      if (!excelProductos.length) { excelFileStatus('No se encontraron productos en el archivo.','err'); return; }
      g('excel-prod-count').textContent = `${excelProductos.length} productos encontrados`;
      g('excel-prod-list').innerHTML = excelProductos.map((p,i) => `
        <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--border);background:${i%2===0?'#fff':'#fdf5f6'}">
          <span style="font-size:11px;color:var(--gray);width:20px;text-align:center">${i+1}</span>
          ${p.img?`<img src="${p.img}" style="width:36px;height:36px;object-fit:cover;border-radius:4px;flex-shrink:0" onerror="this.style.display='none'">`:'<span style="font-size:20px">🧴</span>'}
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.name}</div>
            <div style="font-size:11px;color:var(--gray)">${p.cat} · ${fmt(p.price)}</div>
          </div>
        </div>`).join('');
      g('excel-preview').style.display = 'block';
      excelFileStatus(`✓ ${excelProductos.length} productos listos para subir.`,'ok');
    } catch(e) {
      excelFileStatus('Error al leer el archivo: '+e.message,'err');
    }
  };
  if (file.name.endsWith('.csv')) reader.readAsArrayBuffer(file);
  else reader.readAsArrayBuffer(file);
}

async function subirDesdeExcel() {
  if (!excelProductos.length) return;
  const btn = g('btn-subir-excel');
  btn.disabled = true; btn.textContent = 'Subiendo...';
  excelFileStatus(`Subiendo ${excelProductos.length} productos...`,'info');
  let ok = 0;
  for (const prod of excelProductos) {
    try {
      await guardarProductoFirebase(prod);
      products.push(prod);
      enviarACatalogoSheet(prod);
      ok++;
    } catch(e) { console.error(e); }
  }
  renderStoreGrid(currentCat); renderAdminTable(); updateDash();
  btn.disabled = false; btn.textContent = '⬆️ Subir todos a la tienda';
  if (ok > 0) {
    excelFileStatus(`✓ ${ok} productos subidos a la tienda y al Sheet.`,'ok');
    showToast(`✓ ${ok} productos importados`,'success');
    g('excel-preview').style.display = 'none';
    g('excel-filename').textContent = '';
    g('excel-file').value = '';
    excelProductos = [];
  } else {
    excelFileStatus('No se pudieron subir. Verifica tu conexión.','err');
  }
}

// Cargar SheetJS para leer Excel
(function() {
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  document.head.appendChild(s);
})();

// ══ EXTRACTOR POR PRODUCTO INDIVIDUAL ══
let singleFotoBase64 = null;

function singleStatus(msg, tipo){
  const el=g('single-status');
  el.style.display='block';el.textContent=msg;
  el.style.background=tipo==='ok'?'#eafbf0':tipo==='err'?'#fff0f0':'#eef3fe';
  el.style.color=tipo==='ok'?'#276749':tipo==='err'?'#e53e3e':'#2b6cb0';
}

function cambiarFotoSingle(url){
  singleFotoBase64=null;
  const img=g('single-img-preview');
  const emoji=g('single-emoji');
  if(url){
    img.src=url;
    img.style.display='block';
    emoji.style.display='none';
  } else {
    img.style.display='none';
    emoji.style.display='flex';
  }
}

// Sube VARIAS fotos de galería a Storage y agrega sus enlaces al campo de fotos extra
async function subirFotosGaleria(input){
  const files=[...(input.files||[])]; if(!files.length)return;
  const ta=g('f-imgs-extra'); if(!ta)return;
  showToast('Subiendo '+files.length+' foto(s)…','success');
  let ok=0;
  for(const file of files){
    try{
      const b64=await comprimirImagen(file);
      if(!b64)continue;
      const url=await subirImagenAStorage(b64,'productos');
      ta.value=(ta.value.trim()?ta.value.trim()+'\n':'')+url;
      ok++;
    }catch(e){ showToast('Una foto no se pudo subir','error'); }
  }
  try{ if(typeof chequearFotosExtra==='function') chequearFotosExtra(ta); }catch(e){}
  input.value='';
  if(ok) showToast(ok+' foto(s) agregadas a la galería ✓','success');
}
function subirFotoSingle(input){
  const file=input.files[0];if(!file)return;
  comprimirImagen(file).then(b64=>{
    if(!b64){showToast('No se pudo procesar la imagen','error');return}
    singleFotoBase64=b64; // respaldo
    g('single-foto-url').value='';
    g('single-img-preview').src=b64;
    g('single-img-preview').style.display='block';
    g('single-emoji').style.display='none';
    showToast('Subiendo imagen…','success');
    subirImagenAStorage(b64,'productos').then(url=>{
      singleFotoBase64=url; // guarda el ENLACE, no el base64
      g('single-img-preview').src=url;
      showToast('Imagen lista ✓','success');
    }).catch(e=>{ showToast('No se pudo subir a Storage; se guardó igual','error'); });
  });
}

async function extraerProductoSingle(){
  const url=g('single-url').value.trim();
  if(!url.startsWith('http')){singleStatus('Ingresa un link válido','err');return}
  const btn=g('btn-single-extract');
  btn.disabled=true;btn.textContent='Analizando...';
  singleStatus('Analizando con IA...','info');
  g('single-preview').style.display='none';
  singleFotoBase64=null;
  try{
    const res=await fetchAdmin('/api/generar-descripcion',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nombre:'producto del link: '+url,categoria:'Cabello',modo:'url',url})
    });
    const data=await res.json();
    if(data.error)throw new Error(data.error);
    g('single-nom').value=data.nombre||'';
    g('single-desc').value=data.descripcion||'';
    g('single-precio').value='';
    // Intentar cargar foto desde el link
    const fotoUrl=data.foto||'';
    g('single-foto-url').value=fotoUrl;
    if(fotoUrl){
      g('single-img-preview').src=fotoUrl;
      g('single-img-preview').style.display='block';
      g('single-emoji').style.display='none';
    } else {
      g('single-img-preview').style.display='none';
      g('single-emoji').style.display='flex';
    }
    g('single-preview').style.display='block';
    singleStatus('Info extraída. Revisa y ajusta antes de subir.','ok');
  }catch(e){
    singleStatus('Error al analizar. Verifica el link.','err');
  }
  btn.disabled=false;btn.textContent='🤖 Extraer';
}

async function subirProductoSingle(){
  const name=g('single-nom').value.trim();
  const price=parseInt(g('single-precio').value)||0;
  if(!name){showToast('El nombre no puede estar vacío','error');return}
  if(!price){showToast('Ingresa el precio','error');return}
  const btn=g('btn-single-subir');
  btn.disabled=true;btn.textContent='Subiendo...';
  const fotoUrl=g('single-foto-url').value.trim();
  const img=singleFotoBase64||fotoUrl||null;
  const prod={
    id:Date.now(),name,
    desc:g('single-desc').value.trim(),
    price,oldPrice:null,
    cat:g('single-cat').value,
    brand:g('single-brand')?.value.trim()||null,
    subcat:g('single-subcat')?.value||null,
    stock:'disponible',
    img,emoji:'🧴',badge:null,stars:'★★★★★',colors:null
  };
  try{
    await guardarProductoFirebase(prod);
    products.push(prod);
    enviarACatalogoSheet(prod);
    renderStoreGrid(currentCat);renderAdminTable();updateDash();
    updateBrandFilters();updateSubcatFilters();
    showToast('✓ Producto subido a la tienda','success');
    singleStatus('✓ Producto subido correctamente.','ok');
    g('single-preview').style.display='none';
    g('single-url').value='';
    singleFotoBase64=null;
  }catch(e){
    showToast('Error al subir producto','error');
  }
  btn.disabled=false;btn.textContent='⬆️ Subir producto a la tienda';
}

// ══ PEGAR DESDE EXCEL ══
async function procesarExcel(){
  const texto = g('excel-paste').value.trim();
  if(!texto){impStatus2('Pega los datos del Excel primero','err');return}
  const lineas = texto.split('\n').filter(l=>l.trim());
  if(!lineas.length){impStatus2('No se detectaron filas','err');return}
  const prods = [];
  for(const linea of lineas){
    const cols = linea.split('\t');
    if(cols.length < 2) continue;
    const prod = {
      id: Date.now() + Math.random()*1000|0,
      name: (cols[0]||'').trim(),
      desc: (cols[1]||'').trim(),
      price: parseInt((cols[2]||'0').replace(/\D/g,''))||0,
      oldPrice: null,
      cat: (cols[3]||'Cabello').trim(),
      img: (cols[4]||'').trim()||null,
      emoji:'🧴', badge:null, stars:'★★★★★', sel:true
    };
    if(prod.name) prods.push(prod);
  }
  if(!prods.length){impStatus2('No se pudieron leer los productos. Verifica el formato.','err');return}
  impStatus2(`Subiendo ${prods.length} productos...`,'info');
  let ok=0;
  for(const prod of prods){
    try{
      await guardarProductoFirebase(prod);
      products.push(prod);
      enviarACatalogoSheet(prod);
      ok++;
    }catch(e){console.error(e)}
  }
  renderStoreGrid(currentCat);renderAdminTable();updateDash();
  if(ok>0){
    impStatus2(`✓ ${ok} productos subidos a tu tienda y al Sheet.`,'ok');
    g('excel-paste').value='';
    showToast(`✓ ${ok} productos importados`,'success');
  }else{
    impStatus2('No se pudieron subir. Verifica tu conexión.','err');
  }
}

function impStatus2(msg,tipo){
  const el=g('excel-status');el.style.display='block';el.textContent=msg;
  el.style.background=tipo==='ok'?'#eafbf0':tipo==='err'?'#fff0f0':'#eef3fe';
  el.style.color=tipo==='ok'?'#276749':tipo==='err'?'#e53e3e':'#2b6cb0';
}

// ══ IMPORTAR PRODUCTOS ══
let impProductos=[];
function impStatus(msg,tipo){
  const el=g('imp-status');el.style.display='block';el.textContent=msg;
  el.style.background=tipo==='ok'?'#eafbf0':tipo==='err'?'#fff0f0':'#eef3fe';
  el.style.color=tipo==='ok'?'#276749':tipo==='err'?'#e53e3e':'#2b6cb0';
}
async function importarDesdeUrl(){
  const url=g('imp-url').value.trim();
  if(!url||!url.startsWith('http')){impStatus('Ingresa un link válido','err');return}
  const cat=g('imp-cat').value,margen=parseFloat(g('imp-margen').value)||40;
  impStatus('Analizando la página con IA...','info');
  g('imp-container').style.display='none';
  try{
    const res=await fetchAdmin('/api/extraer-productos',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({url,categoria:cat})
    });
    const data=await res.json();
    if(!data.ok)throw new Error(data.error||'Error desconocido');
    const factor=1+(margen/100);
    impProductos=data.productos.map((p,i)=>({
      id:Date.now()+i,name:p.nombre||'Producto',desc:p.descripcion||'',
      price:Math.round((p.precio_proveedor||50000)*factor),oldPrice:null,
      cat,emoji:p.emoji||'✨',badge:null,stars:'★★★★★',img:null,sel:true
    }));
    impRender();
    impStatus(`${impProductos.length} productos encontrados. Revisa y ajusta antes de subir.`,'ok');
  }catch(e){impStatus('Error al analizar. Verifica la URL e intenta de nuevo.','err')}
}
function impRender(){
  g('imp-count').textContent=`${impProductos.length} productos encontrados`;
  g('imp-list').innerHTML=impProductos.map((p,i)=>`
    <div style="background:#fff;border:1px solid var(--border);padding:14px 16px;display:flex;gap:12px;align-items:flex-start">
      <input type="checkbox" ${p.sel?'checked':''} onchange="impProductos[${i}].sel=this.checked" style="margin-top:3px;width:16px;height:16px;flex-shrink:0;cursor:pointer">
      <div style="font-size:26px;flex-shrink:0">${p.emoji}</div>
      <div style="flex:1;min-width:0">
        <input value="${p.name.replace(/"/g,'&quot;')}" onchange="impProductos[${i}].name=this.value" style="width:100%;font-size:14px;font-weight:500;margin-bottom:6px;border:1px solid var(--border);padding:6px 10px;font-family:var(--sans);outline:none">
        <textarea onchange="impProductos[${i}].desc=this.value" rows="2" style="width:100%;font-size:12px;resize:none;border:1px solid var(--border);padding:6px 10px;font-family:var(--sans);outline:none;line-height:1.5;color:var(--gray)">${p.desc}</textarea>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;flex-shrink:0;min-width:120px">
        <span style="font-size:11px;color:var(--gray)">Precio venta (COP)</span>
        <input type="number" value="${p.price}" onchange="impProductos[${i}].price=parseInt(this.value)||0" style="width:120px;font-size:13px;font-weight:600;text-align:right;border:1px solid var(--border);padding:6px 10px;font-family:var(--sans);outline:none">
        <select onchange="impProductos[${i}].cat=this.value" style="font-size:11px;border:1px solid var(--border);padding:5px;font-family:var(--sans);outline:none">
          ${['Cabello','Skincare','Maquillaje','Corporal'].map(c=>`<option ${p.cat===c?'selected':''}>${c}</option>`).join('')}
        </select>
      </div>
    </div>`).join('');
  g('imp-container').style.display='block';
}
function impSelAll(v){impProductos.forEach(p=>p.sel=v);impRender()}
async function impSubir(){
  const sel=impProductos.filter(p=>p.sel);
  if(!sel.length){impStatus('Selecciona al menos un producto','err');return}
  impStatus(`Subiendo ${sel.length} productos...`,'info');
  const btn=g('imp-btn-subir');btn.disabled=true;btn.textContent='Subiendo...';
  let subidos=0;
  for(const prod of sel){
    try{await guardarProductoFirebase(prod);products.push(prod);enviarACatalogoSheet(prod);subidos++}
    catch(e){console.error(e)}
  }
  renderStoreGrid(currentCat);renderAdminTable();updateDash();
  btn.disabled=false;btn.textContent='Subir seleccionados';
  if(subidos>0){
    impStatus(`✓ ${subidos} productos subidos a tu tienda.`,'ok');
    showToast(`✓ ${subidos} productos importados`,'success');
  }else{
    impStatus('No se pudieron subir los productos.','err');
  }
}

let pedidosCache = [];

async function cargarPedidos(){
  try{
    const snap=await fdb.collection('pedidos').orderBy('fecha','desc').get();
    pedidosCache=snap.docs.map(d=>({id:d.id,...d.data()}));
    renderPedidos();
  }catch(e){g('orders-count').textContent='Error al cargar';console.error(e)}
}

function renderPedidos(){
  g('orders-count').textContent=`${pedidosCache.length} pedidos`;
  g('orders-table').innerHTML=pedidosCache.length?pedidosCache.map(p=>`
    <tr id="order-row-${p.id}">
      <td colspan="8" style="padding:0;border:none">
        <div style="background:#fff;border:1px solid var(--border);border-radius:8px;margin-bottom:12px;overflow:hidden">
          <!-- Cabecera -->
          <div style="background:#faf8f7;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;border-bottom:1px solid var(--border)">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <span style="font-size:12px;color:var(--gray)">📅 ${p.fecha?new Date(p.fecha).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'-'}</span>
              <span style="font-weight:700;font-size:15px;color:var(--primary)">${escHtml(p.total||'-')}</span>
              ${(()=>{const m=p.metodoPago||'Contraentrega';const c=m==='Mercado Pago'?'#009ee3':m==='Addi'?'#16b364':m==='Sistecrédito'?'#0a7d78':'#8a3a50';const ic=m==='Mercado Pago'?'💳':m==='Addi'?'🟢':m==='Sistecrédito'?'🟣':'💵';return `<span style="font-size:11px;font-weight:600;background:${c};color:#fff;padding:3px 10px;border-radius:12px">${ic} ${m}</span>`;})()}
              ${(()=>{const e=p.estado||'';if(/PAGADO/i.test(e))return '<span style="font-size:11px;font-weight:600;background:#eafbf0;color:#276749;padding:3px 10px;border-radius:12px;border:1px solid #bfe9cf">✓ Pagado</span>';if(/rechaz/i.test(e))return '<span style="font-size:11px;font-weight:600;background:#fff0f0;color:#c0392b;padding:3px 10px;border-radius:12px;border:1px solid #f3c0c0">✗ Pago rechazado</span>';if(/sin confirmar/i.test(e))return '<span style="font-size:11px;font-weight:600;background:#fff5e0;color:#b7791f;padding:3px 10px;border-radius:12px;border:1px solid #f0d9a0">⏳ Pago sin confirmar</span>';return '';})()}
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${(()=>{const m=p.metodoPago||'';const yaResuelto=/PAGADO|cancel|rechaz/i.test(p.estado||'');if((m==='Addi'||m==='Sistecrédito')&&p.orderId&&!yaResuelto){return `<button class="act-btn" id="verif-${p.id}" onclick="verificarPagoPedido('${p.id}','${String(p.orderId).replace(/'/g,'')}','${m}')" style="padding:5px 10px;background:#5b3fb8;color:#fff;border:none;font-weight:600" title="Preguntarle a ${m} si este pedido ya quedó pagado">🔄 Verificar pago</button>`;}return '';})()}
              <select onchange="cambiarEstadoPedido('${p.id}',this.value)" style="font-size:12px;border:1px solid var(--border);padding:5px 8px;border-radius:4px;font-family:var(--sans);outline:none;background:#fff;cursor:pointer">
                <option value="⏳ Pendiente" ${(p.estado||'⏳ Pendiente')==='⏳ Pendiente'?'selected':''}>⏳ Pendiente</option>
                <option value="✅ PAGADO" ${/PAGADO/i.test(p.estado||'')?'selected':''}>✅ Pagado</option>
                <option value="📦 Enviado" ${p.estado==='📦 Enviado'?'selected':''}>📦 Enviado</option>
                <option value="✅ Recibido" ${p.estado==='✅ Recibido'?'selected':''}>✅ Recibido</option>
                <option value="❌ Cancelado" ${p.estado==='❌ Cancelado'?'selected':''}>❌ Cancelado</option>
              </select>
              ${p.aceptado?`<span style="font-size:11px;font-weight:600;background:#eafbf0;color:#276749;padding:6px 11px;border-radius:12px;border:1px solid #bfe9cf">✓ Aceptado</span>`:`<button class="act-btn" onclick="aceptarPedido('${p.id}')" style="padding:5px 12px;background:var(--primary);color:#fff;border:none;font-weight:600" title="Aceptar y avisar al cliente">✅ Aceptar</button>`}
              <button class="act-btn" onclick="enviarPedidoAMiWhatsApp('${p.id}')" style="padding:5px 10px;background:#25D366;color:#fff;border:none" title="Enviármelo a MI WhatsApp">📲 A mí</button>
              ${(p.telefono||'').replace(/\D/g,'')?`<button class="act-btn" onclick="confirmarPedidoCliente('${p.id}')" style="padding:5px 10px;background:#128C7E;color:#fff;border:none;font-weight:600" title="Enviar confirmación al WhatsApp del CLIENTE">💬 Confirmar al cliente</button>`:''}
              <button class="act-btn danger" onclick="eliminarPedido('${p.id}')" style="padding:5px 10px">🗑️</button>
            </div>
          </div>
          <!-- Info cliente -->
          <div style="padding:14px 16px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
            <div>
              <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:3px">Cliente</div>
              <div style="font-weight:600;font-size:14px">${escHtml(p.nombre||'-')}</div>
            </div>
            <div>
              <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:3px">Teléfono</div>
              <div style="font-size:13px"><a href="https://wa.me/57${(p.telefono||'').replace(/\D/g,'')}" target="_blank" style="color:var(--primary);text-decoration:none">📱 ${escHtml(p.telefono||'-')}</a></div>
            </div>
            <div>
              <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:3px">Correo</div>
              <div style="font-size:13px">${p.email?`<a href="mailto:${escHtml(p.email)}" style="color:var(--primary);text-decoration:none">✉️ ${escHtml(p.email)}</a>`:'<span style="color:var(--gray)">No dejó correo</span>'}</div>
            </div>
            <div>
              <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:3px">Dirección</div>
              <div style="font-size:13px;color:var(--gray)">${escHtml(p.direccion||'-')}</div>
            </div>
          </div>
          <!-- Productos -->
          <div style="padding:10px 16px 14px;border-top:1px solid var(--border)">
            <div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--gray);margin-bottom:6px">Productos</div>
            ${alertaTotalPedido(p)}${fotosPedidoWeb(p)}
            <div style="font-size:13px;line-height:1.6;color:var(--black)">${(p.productos||'-').split('|').map(pr=>`<div>• ${escHtml(pr.trim())}</div>`).join('')}</div>
          </div>
        </div>
      </td>
    </tr>`).join(''):'<tr><td colspan="8" style="text-align:center;color:var(--gray);padding:40px">No hay pedidos aún</td></tr>';
}

// SEGURIDAD: el total de un pedido lo escribe el navegador del cliente. Si alguien lo cambia para pagar menos
// (sobre todo en contraentrega), aquí sale una alerta comparándolo con los precios reales de la tienda.
function alertaTotalPedido(p){
  const its=Array.isArray(p.items)?p.items:[]; if(!its.length) return '';
  const num=v=>Number(String(v||'').replace(/[^\d]/g,''))||0;
  let minimo=0;
  for(const it of its){
    const pr=products.find(x=>String(x.id)===String(it.id)); if(!pr) return '';
    const precios=[Number(pr.price)||0].concat((pr.tamanos||[]).map(t=>Number(t.p)||0)).filter(x=>x>0);
    minimo+=(precios.length?Math.min(...precios):0)*(Math.max(1,Number(it.qty)||1));
  }
  const esperado=minimo-num(p.descuento)+num(p.envio), total=num(p.total);
  if(!total||!esperado||total>=esperado*0.97) return '';
  return `<div style="background:#fff4e5;border:1px solid #f5c77e;color:#8a4b00;border-radius:8px;padding:8px 10px;font-size:12.5px;margin-bottom:8px">⚠️ <b>Revisa el total:</b> dice ${escHtml(p.total)}, pero con los precios de la tienda debería ser al menos ${'$'+Math.round(esperado).toLocaleString('es-CO')}. Puede ser un cambio de precio o un pedido alterado: confírmalo antes de despachar.</div>`;
}

// Fotos de lo que pidió el cliente (sale de la lista de productos de la tienda)
function fotosPedidoWeb(p){
  const its=(Array.isArray(p.items)?p.items:[]).map(it=>({it,pr:products.find(x=>String(x.id)===String(it.id))})).filter(x=>x.pr&&x.pr.img);
  if(!its.length) return '';
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'+its.slice(0,8).map(({it,pr})=>
    `<div style="position:relative" title="${escHtml(pr.name||'')}"><img src="${escHtml(pr.img)}" alt="" loading="lazy" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--border);background:#faf8f6">${Number(it.qty)>1?`<span style="position:absolute;top:-6px;right:-6px;background:var(--primary);color:#fff;font-size:11px;font-weight:700;border-radius:10px;padding:1px 6px">×${Number(it.qty)}</span>`:''}</div>`).join('')+'</div>';
}

// Aceptar pedido: recién aquí se envía el correo de confirmación al cliente
async function aceptarPedido(id){
  const p=pedidosCache.find(x=>x.id===id);if(!p)return;
  if(!confirm('¿Aceptar este pedido?'+(p.email?' Se enviará el correo de confirmación al cliente.':' (El cliente no dejó correo.)')))return;
  try{
    if(p.email){
      // El "valor a pagar" solo se envía en pedidos contra entrega (los de Mercado Pago / Addi ya pagaron en línea)
      const esContra=!(p.metodoPago&&/mercado|addi/i.test(p.metodoPago));
      const mensaje=esContra
        ?'¡Tu pedido fue confirmado! Lo estamos preparando. El pago es contra entrega. 🌸'
        :'¡Tu pedido y tu pago fueron confirmados! Lo estamos preparando y pronto te avisaremos cuando sea enviado. 🌸';
      enviarCorreoEstado(p.email,p.nombre,'✅ Recibido',mensaje,p.productos,esContra?p.total:'');
    }
    await fdb.collection('pedidos').doc(id).update({aceptado:true});
    p.aceptado=true;
    renderPedidos();
    showToast(p.email?'Pedido aceptado y cliente notificado ✓':'Pedido aceptado ✓','success');
  }catch(e){showToast('Error: '+e.message,'error');}
}
async function cambiarEstadoPedido(id, estado){
  try{
    await fdb.collection('pedidos').doc(id).update({estado});
    const p=pedidosCache.find(x=>x.id===id);
    if(p) p.estado=estado;
    // Avisar al cliente por correo si tiene email
    if(p&&p.email){
      const mensajes={
        '⏳ Pendiente':'Tu pedido está pendiente de confirmación.',
        '📦 Enviado':'¡Buenas noticias! Tu pedido ya fue enviado y va en camino. 🚚',
        '✅ Recibido':'Tu pedido fue entregado. ¡Esperamos que lo disfrutes! Gracias por confiar en nosotros. 💕',
        '❌ Cancelado':'Tu pedido fue cancelado. Si tienes dudas, escríbenos por WhatsApp.'
      };
      enviarCorreoEstado(p.email,p.nombre,estado,mensajes[estado]||'');
    }
    showToast('Estado actualizado ✓','success');
  }catch(e){showToast('Error al actualizar','error')}
}

// Le pregunta a la pasarela (Addi/Sistecrédito) si el pedido ya quedó pagado y actualiza el chulo.
async function verificarPagoPedido(id, orderId, metodo){
  const btn=document.getElementById('verif-'+id);
  if(btn){ btn.disabled=true; btn.textContent='⏳ Consultando…'; }
  const restaurar=()=>{ if(btn){ btn.disabled=false; btn.textContent='🔄 Verificar pago'; } };
  try{
    const url = metodo==='Sistecrédito'
      ? '/api/sistecredito?action=verificar&orderId='+encodeURIComponent(orderId)
      : '/api/addi-pago?action=estado&orderId='+encodeURIComponent(orderId);
    const res=await fetch(url);
    const d=await res.json().catch(()=>({}));
    if(d && d.ok && d.panel){
      const p=pedidosCache.find(x=>x.id===id);
      if(p) p.estado=d.panel;
      renderPedidos();
      showToast(/PAGADO/i.test(d.panel)?('✅ '+metodo+': pago confirmado'):('❌ '+metodo+': quedó cancelado'),'success');
      return;
    }
    if(d && (d.pendiente || (d.ok && !d.panel))){
      showToast('Aún no hay respuesta de '+metodo+' para este pedido. Si el cliente no ha terminado de pagar, no despaches todavía.','error');
      restaurar(); return;
    }
    showToast((d && d.error) ? d.error : ('No pude consultar con '+metodo),'error');
    restaurar();
  }catch(e){ showToast('Error de conexión al verificar','error'); restaurar(); }
}

function enviarPedidoAMiWhatsApp(id){
  const p=pedidosCache.find(x=>x.id===id);
  if(!p){showToast('Pedido no encontrado','error');return}
  const productos=(p.productos||'').split('|').map(pr=>'• '+pr.trim()).join('\n');
  // Medio de pago (claro)
  const medio = p.metodoPago==='Mercado Pago' ? '💳 Mercado Pago (pago en línea)'
    : p.metodoPago==='Addi' ? '🟢 Addi (a cuotas)'
    : '💵 Contra entrega (paga al recibir)';
  const msg=`🛍️ *PEDIDO ARTEMISA BEAUTY*\n\n`+
    `👤 *Cliente:* ${p.nombre||'-'}\n`+
    (p.documento?`🪪 *Documento:* ${p.documento}\n`:'')+
    `📱 *Teléfono:* ${p.telefono||'-'}\n`+
    `✉️ *Correo:* ${p.email||'No dejó'}\n`+
    `📍 *Dirección:* ${p.direccion||'-'}\n\n`+
    `*Productos:*\n${productos}\n\n`+
    `🚚 *Envío:* ${p.envio||'-'}\n`+
    `💰 *Total (con envío):* ${p.total||'-'}\n`+
    `💳 *Medio de pago:* ${medio}\n`+
    `📌 *Estado:* ${p.estado||'⏳ Pendiente'}\n`+
    `📅 ${p.fecha?new Date(p.fecha).toLocaleString('es-CO'):''}`;
  const url=`https://wa.me/573107809662?text=${encodeURIComponent(msg)}`;
  window.open(url,'_blank');
}

// Envía un mensaje de confirmación bonito al WhatsApp del CLIENTE (al número que dejó)
function confirmarPedidoCliente(id){
  const p=pedidosCache.find(x=>x.id===id);
  if(!p){showToast('Pedido no encontrado','error');return}
  let tel=(p.telefono||'').replace(/\D/g,'');
  if(!tel){showToast('Este pedido no tiene teléfono del cliente','error');return}
  // Formato internacional Colombia: si no empieza por 57, se lo agrega
  if(!tel.startsWith('57')) tel='57'+tel;
  const productos=(p.productos||'').split('|').filter(Boolean).map(pr=>'• '+pr.trim()).join('\n');
  const medio = p.metodoPago==='Mercado Pago' ? 'Mercado Pago'
    : p.metodoPago==='Addi' ? 'Addi (a cuotas)'
    : p.metodoPago==='Sistecrédito' ? 'Sistecrédito (a cuotas)'
    : 'Pago contra entrega';
  const primerNombre=(p.nombre||'').trim().split(' ')[0]||'';
  const msg=`¡Hola ${primerNombre}! 🌸\n\n`+
    `Gracias por tu compra en *Artemisa Beauty* 💕 Tu pedido quedó *confirmado* y lo estamos preparando con mucho cariño.\n\n`+
    `🛍️ *Tu pedido:*\n${productos}\n\n`+
    `🚚 *Envío:* ${p.envio||'-'}\n`+
    `💰 *Total:* ${p.total||'-'}\n`+
    `💳 *Pago:* ${medio}\n`+
    (p.direccion?`📍 *Entrega en:* ${p.direccion}\n`:'')+
    `\nTe escribiremos apenas tu pedido salga para entrega. Si tienes cualquier duda, respóndenos por aquí 💬\n\n`+
    `Con cariño,\n*Artemisa Beauty* 🌿✨`;
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`,'_blank');
}

async function eliminarPedido(id){
  if(!confirm('¿Eliminar este pedido?'))return;
  try{
    await fdb.collection('pedidos').doc(id).delete();
    pedidosCache=pedidosCache.filter(p=>p.id!==id);
    renderPedidos();
    showToast('Pedido eliminado','error');
  }catch(e){showToast('Error al eliminar','error')}
}

async function exportarPedidosExcel(){
  if(!pedidosCache.length){showToast('No hay pedidos para exportar','error');return}
  // Exportar como CSV compatible con Excel
  let csv='Fecha,Cliente,Teléfono,Dirección,Productos,Total,Estado\n';
  pedidosCache.forEach(p=>{
    const fecha=p.fecha?new Date(p.fecha).toLocaleDateString('es-CO'):'-';
    csv+=`"${fecha}","${p.nombre||''}","${p.telefono||''}","${p.direccion||''}","${(p.productos||'').replace(/"/g,"'")}","${p.total||''}","${p.estado||'⏳ Pendiente'}"\n`;
  });
  const bom='\uFEFF';
  const a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(bom+csv);
  a.download='pedidos-artemisa.csv';
  a.click();
  showToast('Excel exportado ✓','success');
}

// ══ SUSCRIPTORES ══
async function cargarSuscriptores(){
  try{
    const snap=await fdb.collection('suscriptores').orderBy('fecha','desc').get();
    const subs=snap.docs.map(d=>({id:d.id,...d.data()}));
    g('sub-count').textContent=`${subs.length} suscriptores`;
    g('sub-table').innerHTML=subs.length?subs.map((s,i)=>`
      <tr>
        <td style="color:var(--gray);font-size:12px">${i+1}</td>
        <td style="font-weight:500">${escHtml(s.email||'')}</td>
        <td style="color:var(--gray);font-size:12px">${s.fecha?new Date(s.fecha).toLocaleDateString('es-CO'):'-'}</td>
        <td><button class="act-btn danger" onclick="borrarSuscriptor('${String(s.id).replace(/['\\]/g,'')}','${(s.email||'').replace(/['\\<>]/g,'')}')" title="Borrar">🗑️</button></td>
      </tr>`).join(''):'<tr><td colspan="4" style="text-align:center;color:var(--gray);padding:20px">No hay suscriptores aún</td></tr>';
  }catch(e){g('sub-count').textContent='Error al cargar';console.error(e)}
}
async function borrarSuscriptor(id,email){
  if(!confirm('¿Borrar el correo '+(email||'')+' de la lista?'))return;
  try{ await fdb.collection('suscriptores').doc(id).delete(); showToast('Correo eliminado','error'); cargarSuscriptores(); }
  catch(e){ showToast('No se pudo borrar','error'); console.error(e); }
}
// Envía un correo (asunto + mensaje) a TODOS los suscriptores.
async function enviarCorreoMasivo(){
  const asunto=(g('nl-asunto')?.value||'').trim();
  const mensaje=(g('nl-mensaje')?.value||'').trim();
  if(!asunto||!mensaje){showToast('Escribe el asunto y el mensaje','error');return;}
  if(!asegurarEmailJS()){showToast('EmailJS no está disponible','error');return;}
  if(!EMAILJS_CONFIG.templateNewsletter){
    showToast('Falta configurar la plantilla de newsletter (ver instrucciones)','error');
    return;
  }
  const btn=g('nl-btn');
  const estado=g('nl-estado');
  btn.disabled=true;
  try{
    const snap=await fdb.collection('suscriptores').get();
    // Lista única de correos válidos
    const correos=[...new Set(snap.docs.map(d=>(d.data().email||'').trim()).filter(e=>e&&e.indexOf('@')>0))];
    if(!correos.length){showToast('No hay correos para enviar','error');btn.disabled=false;return;}
    if(!confirm('Vas a enviar este correo a '+correos.length+' suscriptores. ¿Continuar?')){btn.disabled=false;return;}
    let ok=0, fail=0;
    for(let i=0;i<correos.length;i++){
      if(estado)estado.textContent=`Enviando ${i+1} de ${correos.length}…`;
      try{
        await emailjs.send(EMAILJS_CONFIG.serviceId,EMAILJS_CONFIG.templateNewsletter,{
          email:correos[i], asunto, mensaje, cliente:'Hola'
        });
        ok++;
      }catch(e){ fail++; console.error('Newsletter a '+correos[i]+':',e); }
      await new Promise(r=>setTimeout(r,350)); // pausa para no saturar EmailJS
    }
    if(estado)estado.textContent='';
    showToast('✓ Enviados: '+ok+(fail?(' · Fallidos: '+fail):''),'success');
  }catch(e){ showToast('Error al enviar','error'); console.error(e); }
  btn.disabled=false;
}

function exportarSuscriptores(){
  const rows=g('sub-table').querySelectorAll('tr');
  let csv='Correo,Fecha\n';
  rows.forEach(r=>{
    const cols=r.querySelectorAll('td');
    if(cols.length>=2) csv+=`${cols[1].textContent},${cols[2].textContent}\n`;
  });
  const a=document.createElement('a');
  a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);
  a.download='suscriptores-artemisa.csv';
  a.click();
}

// ══ RESEÑAS ══
let reviews=[
  {id:1,name:'Valentina M.',city:'Bogotá',stars:'★★★★★',emoji:'💄',text:'Llevo tres meses usando el sérum vitamina C y mi piel se ve completamente diferente. ¡Lo recomiendo a todas!'},
  {id:2,name:'Sofía R.',city:'Medellín',stars:'★★★★★',emoji:'🌸',text:'Excelente atención y los productos llegaron súper bien empacados. La mascarilla hidratante es mi favorita del momento.'},
  {id:3,name:'Camila T.',city:'Cali',stars:'★★★★★',emoji:'✨',text:'Artemisa Beauty se convirtió en mi tienda de confianza. Productos de calidad premium a precios justos. 100% recomendada.'},
];
let selReviewEmoji='💄';

function renderReviews(){
  if(g('reviews-grid'))g('reviews-grid').innerHTML=reviews.map(r=>`
    <div class="review-card">
      <div class="review-quote">"</div>
      <div class="review-stars">${escHtml(r.stars)}</div>
      <p class="review-text">${escHtml(r.text)}</p>
      <div class="review-author">
        <div class="review-avatar">${escHtml(r.emoji)}</div>
        <div><div class="review-name">${escHtml(r.name)}</div><div class="review-city">${escHtml(r.city)}</div></div>
      </div>
    </div>`).join('');
  if(g('reviews-admin-list')){
    g('reviews-admin-list').innerHTML=`<table>
      <thead><tr><th>Cliente</th><th>Ciudad</th><th>Estrellas</th><th>Reseña</th><th>Acciones</th></tr></thead>
      <tbody>${reviews.map(r=>`
        <tr>
          <td><strong>${escHtml(r.emoji)} ${escHtml(r.name)}</strong></td>
          <td style="color:var(--gray);font-size:12px">${escHtml(r.city)}</td>
          <td style="color:var(--gold)">${escHtml(r.stars)}</td>
          <td style="font-size:12px;color:var(--gray);max-width:200px">${escHtml(String(r.text||'').substring(0,60))}...</td>
          <td><button class="act-btn danger" onclick="delReview(${r.id})">🗑️</button></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  }
}

function openReviewModal(){
  selReviewEmoji='💄';
  const emojis=['💄','🌸','✨','💅','🧴','🌺','🫧','🩷','💋','🧖'];
  g('rv-emoji-grid').innerHTML=emojis.map(e=>`<div class="emoji-opt${e===selReviewEmoji?' sel':''}" style="cursor:pointer;padding:6px;border:2px solid transparent;border-radius:4px;font-size:22px" onclick="selReviewEmoji='${e}';document.querySelectorAll('#rv-emoji-grid .emoji-opt').forEach(x=>x.style.borderColor='transparent');this.style.borderColor='var(--black)'">${e}</div>`).join('');
  ['rv-name','rv-city','rv-text'].forEach(id=>g(id).value='');
  g('review-overlay').classList.add('open');
}
function closeReviewModal(){g('review-overlay').classList.remove('open')}
async function saveReview(){
  const name=g('rv-name').value.trim(),text=g('rv-text').value.trim();
  if(!name||!text){showToast('Completa nombre y reseña','error');return}
  const r={id:Date.now(),name,city:g('rv-city').value.trim()||'Colombia',stars:g('rv-stars').value,emoji:selReviewEmoji,text};
  reviews.push(r);
  renderReviews();
  try{await fdb.collection('config').doc('reviews').set({list:reviews});showToast('Reseña guardada ✓','success')}
  catch(e){showToast('Reseña agregada (sin guardar en nube)','error')}
  closeReviewModal();
}
function delReview(id){
  if(!confirm('¿Eliminar esta reseña?'))return;
  reviews=reviews.filter(r=>r.id!==id);
  renderReviews();
  fdb.collection('config').doc('reviews').set({list:reviews});
  showToast('Reseña eliminada','error');
}
async function cargarReviewsFirebase(){
  try{
    const doc=await fdb.collection('config').doc('reviews').get();
    if(doc.exists&&doc.data().list?.length){reviews=doc.data().list;renderReviews()}
  }catch(e){console.error('Error reseñas:',e)}
}

// ══ CHATBOT LUNA ══
const CHAT_LIMIT = 15;   // tope de preguntas por día (por navegador) para no gastar tokens de más
const CHAT_NUDGE = 10;   // a esta cantidad, Luna sugiere seguir por WhatsApp (sin cortar aún)
let chatHistorial = [];
let chatAbierto = false;
let chatEnviando = false; // candado: evita que taps en ráfaga lancen muchas consultas a la vez

function getChatUso(){
  const hoy = new Date().toDateString();
  const data = JSON.parse(localStorage.getItem('luna_uso')||'{}');
  if(data.fecha !== hoy) return 0;
  return data.count || 0;
}
function incrementarChatUso(){
  const hoy = new Date().toDateString();
  const count = getChatUso() + 1;
  localStorage.setItem('luna_uso', JSON.stringify({fecha:hoy, count}));
  return count;
}

function toggleChat(){
  chatAbierto = !chatAbierto;
  const win = g('chat-window');
  win.style.display = chatAbierto ? 'flex' : 'none';
  win.style.flexDirection = 'column';
  if(chatAbierto){
    const uso = getChatUso();
    if(uso >= CHAT_LIMIT){
      g('chat-limit-msg').style.display = 'block';
      g('chat-input-area').style.display = 'none';
    }
    g('chat-input').focus();
    scrollChatBottom();
  }
}

function scrollChatBottom(){
  const msgs = g('chat-messages');
  setTimeout(()=>msgs.scrollTop=msgs.scrollHeight, 100);
}

function agregarMensaje(texto, tipo){
  const msgs = g('chat-messages');
  const div = document.createElement('div');
  div.style.cssText = tipo === 'user'
    ? 'background:var(--primary);color:#fff;padding:10px 14px;border-radius:12px 12px 4px 12px;font-size:13px;line-height:1.5;max-width:85%;align-self:flex-end'
    : 'background:var(--primary-light);padding:10px 14px;border-radius:12px 12px 12px 4px;font-size:13px;line-height:1.5;max-width:85%';
  if(tipo === 'user'){
    div.textContent = texto;
  }else{
    // Formatear negritas **texto** y saltos de línea de forma segura
    const escapado = texto
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const conFormato = escapado
      .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
      .replace(/\n/g,'<br>');
    div.innerHTML = conFormato;
  }
  msgs.appendChild(div);
  scrollChatBottom();
}

function agregarTyping(){
  const msgs = g('chat-messages');
  const div = document.createElement('div');
  div.id = 'typing-indicator';
  div.style.cssText = 'background:var(--primary-light);padding:10px 14px;border-radius:12px 12px 12px 4px;font-size:13px;color:var(--gray)';
  div.textContent = 'Luna está escribiendo...';
  msgs.appendChild(div);
  scrollChatBottom();
}

async function enviarMensaje(){
  if(chatEnviando) return; // ya hay una pregunta en curso: ignora taps repetidos
  const input = g('chat-input');
  const texto = input.value.trim();
  if(!texto) return;

  const uso = getChatUso();
  if(uso >= CHAT_LIMIT){
    g('chat-limit-msg').style.display = 'block';
    g('chat-input-area').style.display = 'none';
    return;
  }

  chatEnviando = true;
  const sendBtn = g('chat-send');
  if(sendBtn){ sendBtn.disabled = true; sendBtn.style.opacity = '.5'; sendBtn.style.cursor = 'default'; }
  if(input) input.disabled = true;
  input.value = '';
  agregarMensaje(texto, 'user');
  chatHistorial.push({role:'user', content:texto});
  agregarTyping();

  const nuevaUso = incrementarChatUso();
  if(nuevaUso >= CHAT_LIMIT){
    g('chat-limit-msg').style.display = 'block';
    g('chat-input-area').style.display = 'none';
  }

  try{
    // Enviamos TODOS los productos (no solo los primeros), en formato compacto para que Luna los conozca todos.
    const listaProd = products.filter(p=>!estaOculto(p));
    const prodInfo = listaProd.map(p=>{
      const estado = estaAgotado(p) ? 'AGOTADO' : (p.stock==='preventa' ? 'En preventa' : 'Disponible');
      const precio = p.price ? '$'+p.price.toLocaleString('es-CO') : 'consultar';
      const desc = p.desc ? p.desc.substring(0,90).replace(/\s+/g,' ').trim() : '';
      let linea = `- ${p.name} (${p.cat}`;
      if(p.brand) linea += `, marca: ${p.brand}`;
      if(p.subcat) linea += `, para: ${p.subcat}`;
      linea += `) | ${precio}`;
      if(p.oldPrice && p.price && p.oldPrice>p.price) linea += ` (oferta, antes $${p.oldPrice.toLocaleString('es-CO')})`;
      linea += ` | ${estado}`;
      // Tonos: resumen compacto (cantidad + algunos ejemplos) para no inflar el texto
      if(Array.isArray(p.coloresLista) && p.coloresLista.length){
        const disp = p.coloresLista.filter(c=>c&&c.name && !(typeof c.stock==='number'&&c.stock<=0)).map(c=>c.name);
        if(disp.length) linea += ` | ${disp.length} tono(s)${disp.length?': '+disp.slice(0,8).join(', ')+(disp.length>8?'…':''):''}`;
      }
      // Tamaños / presentaciones con precio
      if(Array.isArray(p.tamanos) && p.tamanos.length){
        const tt = p.tamanos.filter(t=>t&&t.t).map(t=>`${t.t}${t.p?' $'+Number(t.p).toLocaleString('es-CO'):''}`);
        if(tt.length) linea += ` | ${p.tamanoLabel||'Presentaciones'}: ${tt.join(', ')}`;
      } else if(p.tamano){ linea += ` | Presentación: ${p.tamano}`; }
      if(desc) linea += ` | ${desc}`;
      return linea;
    }).join('\n');
    // Info de la tienda (envíos, pagos, cómo comprar) — dinámica según tu configuración
    const envioLineas = Object.keys(COSTOS_ENVIO).map(d=>`${d}: $${(COSTOS_ENVIO[d]||0).toLocaleString('es-CO')}`).join(' · ');
    const infoTienda = [
      'ENVÍOS:',
      `- Costo por departamento: ${envioLineas || 'se cotiza por WhatsApp'}.`,
      (ENVIO_GRATIS_DESDE>0 ? `- Envío GRATIS en compras desde $${ENVIO_GRATIS_DESDE.toLocaleString('es-CO')}.` : '- No hay envío gratis por ahora.'),
      '- Si el departamento no aparece, se cotiza por WhatsApp. Envíos a todo Colombia.',
      '',
      'MEDIOS DE PAGO:',
      '- 💳 Mercado Pago: tarjeta de crédito/débito, PSE y Nequi (pago en línea inmediato).',
      '- 🔵 Addi: paga a cuotas (o con PSE). Aprobación rápida con la cédula.',
      '- 🟢 Sistecrédito: paga a cuotas con tu cupo Sistecrédito.',
      '- 📲 Pago contra entrega: pagas cuando recibes el pedido (según cobertura).',
      '',
      'CÓMO COMPRAR (pasos):',
      '1) Elige el producto y, si aplica, su color/tono y presentación (tamaño).',
      '2) Toca “Agregar al carrito” (puedes seguir agregando más).',
      '3) Abre el carrito y completa tus datos (nombre, cédula, teléfono, ciudad y dirección).',
      '4) Elige departamento para ver el envío y escoge el medio de pago.',
      '5) Confirma. También puedes pedir por WhatsApp si prefieres.',
      '',
      'CONTACTO / DEVOLUCIONES:',
      '- WhatsApp: +57 310 7809662. Las devoluciones o cambios se gestionan por ese WhatsApp.'
    ].join('\n');
    const res = await fetch('/api/chatbot',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        mensaje: texto,
        historial: chatHistorial.slice(-6),
        productos: prodInfo,
        tienda: infoTienda
      })
    });
    const data = await res.json();
    const respuesta = data.respuesta || 'Lo siento, intenta de nuevo.';
    const typing = document.getElementById('typing-indicator');
    if(typing) typing.remove();
    agregarMensaje(respuesta, 'bot');
    chatHistorial.push({role:'assistant', content:respuesta});
    // Aviso suave al llegar a varias preguntas: invitar al WhatsApp (una sola vez)
    if(nuevaUso === CHAT_NUDGE){
      agregarMensaje('Oye, llevamos varias preguntas 🌸 Para algo más detallado o para cerrar tu compra rápido, también puedes escribirme al WhatsApp 👉 +57 310 7809662. ¡Con gusto te ayudo por allá! 💬', 'bot');
    }
  }catch(e){
    const typing = document.getElementById('typing-indicator');
    if(typing) typing.remove();
    agregarMensaje('Ups, hubo un error. Intenta de nuevo 🌸', 'bot');
  }finally{
    // Libera el candado y reactiva el input/botón, pase lo que pase
    chatEnviando = false;
    const sendBtn = g('chat-send');
    if(sendBtn){ sendBtn.disabled = false; sendBtn.style.opacity = '1'; sendBtn.style.cursor = 'pointer'; }
    const inp = g('chat-input');
    if(inp && getChatUso() < CHAT_LIMIT){ inp.disabled = false; inp.focus(); }
  }
}

// ══ TOAST ══
function showToast(msg,type){const t=g('toast');t.textContent=msg;t.className='toast '+(type||'');t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)}

// ══ CARRITO PERSISTENTE + URL PRODUCTO ══
function loadCart(){try{const s=localStorage.getItem('artemisa_cart');if(s){cart=JSON.parse(s);updateCartUI();}}catch(e){}}
// Link para compartir: pasa por /api/p (muestra foto+nombre+precio en la vista previa y redirige a la tienda)
function getProductUrl(id){return window.location.origin+'/api/p?id='+id;}
// Link directo a la tienda abriendo el producto (uso interno)
function getProductUrlTienda(id){return window.location.origin+window.location.pathname+'?producto='+id;}
let _productoAbiertoDeURL=false;
function checkProductUrl(){
  const params=new URLSearchParams(window.location.search);
  const pid=params.get('producto');
  if(!pid||_productoAbiertoDeURL)return;
  let intentos=0;
  const abrir=()=>{
    if(_productoAbiertoDeURL)return;
    intentos++;
    const p=products.find(x=>String(x.id)===String(pid));
    if(p){_productoAbiertoDeURL=true;openProductDetail(p.id);return;}
    if(intentos<60)setTimeout(abrir,300); // reintenta ~18s mientras cargan los productos
  };
  abrir();
}
// Red de seguridad: empieza a intentar abrir el producto apenas carga la página,
// sin depender de cuándo responda Firebase (el reintento espera a que lleguen los productos)
window.addEventListener('load',()=>{setTimeout(checkProductUrl,300);});
async function marcarPedidoPagado(estado){
  try{
    const pid=localStorage.getItem('ab_pedido_pendiente');
    if(pid){
      await fdb.collection('pedidos').doc(pid).update({estado});
      localStorage.removeItem('ab_pedido_pendiente');
    }
  }catch(e){}
}
function checkPagoRetorno(){
  const params=new URLSearchParams(window.location.search);
  const pago=params.get('pago');
  if(pago==='exitoso'){
    cart=[];if(typeof saveCart==='function')saveCart();if(typeof updateCartUI==='function')updateCartUI();
    marcarPedidoPagado('✅ PAGADO (en línea)');
    setTimeout(()=>alert('✅ ¡Pago aprobado! Tu pedido fue confirmado. Revisa tu correo y te contactaremos para coordinar la entrega. 🌸'),600);
    history.replaceState(null,'',window.location.pathname);
  }else if(pago==='fallido'){
    marcarPedidoPagado('❌ Pago rechazado');
    setTimeout(()=>alert('❌ El pago no se pudo completar. Puedes intentar de nuevo o escribirnos por WhatsApp.'),600);
    history.replaceState(null,'',window.location.pathname);
  }else if(pago==='pendiente'){
    setTimeout(()=>alert('⏳ Tu pago está pendiente de confirmación. Te avisaremos cuando se acredite.'),600);
    history.replaceState(null,'',window.location.pathname);
  }
  // Retorno de Addi
  const addi=params.get('pago_addi');
  if(addi!==null){
    const est=(params.get('status')||params.get('transactionStatus')||params.get('applicationStatus')||'').toLowerCase();
    if(est.includes('approved')){
      cart=[];if(typeof saveCart==='function')saveCart();if(typeof updateCartUI==='function')updateCartUI();
      marcarPedidoPagado('✅ PAGADO (Addi)');
      setTimeout(()=>alert('✅ ¡Tu crédito con Addi fue aprobado! Tu pedido quedó confirmado. Te contactaremos para coordinar la entrega. 🌸'),600);
    }else if(est.includes('rejected')||est.includes('declined')||est.includes('abandoned')){
      marcarPedidoPagado('❌ Addi no aprobado');
      setTimeout(()=>alert('No se completó el pago con Addi. Puedes intentar de nuevo o elegir otro método. 🌸'),600);
    }else{
      setTimeout(()=>alert('⏳ Estamos verificando tu solicitud con Addi. Te avisaremos por correo cuando tengamos la respuesta. 🌸'),600);
    }
    history.replaceState(null,'',window.location.pathname);
  }
  // Retorno de Sistecrédito
  const siste=params.get('pago_siste');
  if(siste!==null){
    cart=[];if(typeof saveCart==='function')saveCart();if(typeof updateCartUI==='function')updateCartUI();
    const ref=params.get('paymentRef')||'';
    const verificar=()=>{
      fetch('/api/sistecredito?action=estado&id='+encodeURIComponent(ref)).then(r=>r.json()).then(e=>{
        const est=(e.estado||'').toLowerCase();
        if(est==='approved'){
          marcarPedidoPagado('✅ PAGADO (Sistecrédito)');
          alert('✅ ¡Tu crédito con Sistecrédito fue aprobado! Tu pedido quedó confirmado. Te contactaremos para coordinar la entrega. 🌸');
        }else if(['rejected','cancelled','expired','abandoned','failed'].includes(est)){
          marcarPedidoPagado('❌ Sistecrédito no aprobado');
          alert('No se completó el pago con Sistecrédito. Puedes intentar de nuevo o elegir otro método. 🌸');
        }else{
          alert('⏳ Estamos verificando tu pago con Sistecrédito. Te avisaremos por correo cuando se confirme. 🌸');
        }
      }).catch(()=>{ alert('⏳ Estamos verificando tu pago con Sistecrédito. Te avisaremos por correo cuando se confirme. 🌸'); });
    };
    if(ref){ setTimeout(verificar,600); }
    else{ setTimeout(()=>alert('⏳ Estamos verificando tu pago con Sistecrédito. Te avisaremos por correo cuando se confirme. 🌸'),600); }
    history.replaceState(null,'',window.location.pathname);
  }
}
checkPagoRetorno();
function compartirProducto(id){const url=getProductUrl(id);if(navigator.share){const p=products.find(x=>x.id===id);navigator.share({title:p?.name||'Artemisa Beauty',text:'Mira este producto',url});}else{navigator.clipboard.writeText(url).then(()=>showToast('Link copiado ✓','success'));}}

// ══ CATEGORÍAS Y SUBCATEGORÍAS ══
let categorias=['Skincare','Maquillaje','Cabello','Corporal'];
let subcategorias=['Caspa','Cabello graso','Caída del cabello','Cabello seco','Puntas dañadas','Piel seca','Acné','Manchas'];

function renderCategorias(){
  const el=g('cats-list');if(!el)return;
  el.innerHTML=categorias.map((c,i)=>`<div style="display:flex;align-items:center;gap:6px;background:var(--primary-light);padding:6px 12px;border-radius:20px"><span style="font-size:13px;font-weight:500">${c}</span><button onclick="borrarCategoria(${i})" style="background:none;border:none;cursor:pointer;color:var(--primary);font-size:16px;line-height:1;padding:0">×</button></div>`).join('');
  actualizarSelectCats();
}
function renderSubcategorias(){
  const el=g('subcats-list');if(!el)return;
  el.innerHTML=subcategorias.map((c,i)=>`<div style="display:flex;align-items:center;gap:6px;background:#eef3fe;padding:6px 12px;border-radius:20px"><span style="font-size:13px;font-weight:500">${c}</span><button onclick="borrarSubcategoria(${i})" style="background:none;border:none;cursor:pointer;color:#2b6cb0;font-size:16px;line-height:1;padding:0">×</button></div>`).join('');
  actualizarSelectSubcats();
}
function actualizarSelectCats(){
  const sel=g('f-cat');if(sel){const a=sel.value;sel.innerHTML=categorias.map(c=>`<option value="${c}">${c}</option>`).join('');if(a)sel.value=a;}
  const selS=g('single-cat');if(selS){const a=selS.value;selS.innerHTML=categorias.map(c=>`<option value="${c}">${c}</option>`).join('');if(a)selS.value=a;}
  if(typeof renderCatFilters==='function')renderCatFilters();
}
function actualizarSelectSubcats(){
  const opts=`<option value="">Sin subcategoría</option>`+subcategorias.map(c=>`<option value="${c}">${c}</option>`).join('');
  const sel=g('f-subcat');if(sel){const a=sel.value;sel.innerHTML=opts;if(a)sel.value=a;}
  const sel2=g('single-subcat');if(sel2){const a=sel2.value;sel2.innerHTML=opts;if(a)sel2.value=a;}
}

function agregarCategoria(){
  const inp=g('new-cat-input'),v=inp.value.trim();
  if(!v){showToast('Escribe el nombre','error');return}
  if(categorias.includes(v)){showToast('Ya existe','error');return}
  categorias.push(v);inp.value='';renderCategorias();showToast('Categoría agregada ✓','success');
}
function borrarCategoria(i){if(!confirm(`¿Eliminar "${categorias[i]}"?`))return;categorias.splice(i,1);renderCategorias();}
function agregarSubcategoria(){
  const inp=g('new-subcat-input'),v=inp.value.trim();
  if(!v){showToast('Escribe el nombre','error');return}
  if(subcategorias.includes(v)){showToast('Ya existe','error');return}
  subcategorias.push(v);inp.value='';renderSubcategorias();showToast('Subcategoría agregada ✓','success');
}
function borrarSubcategoria(i){if(!confirm(`¿Eliminar "${subcategorias[i]}"?`))return;subcategorias.splice(i,1);renderSubcategorias();}
function nuevaSubcatRapida(){
  const v=(prompt('Nombre de la nueva subcategoría (ej: Frizz, Resequedad):')||'').trim();
  if(!v)return;
  if(!subcategorias.includes(v))subcategorias.push(v);
  actualizarSelectSubcats();
  const sel=g('f-subcat');if(sel)sel.value=v;
  guardarCategoriasFirebase();
  showToast('Subcategoría "'+v+'" agregada ✓','success');
}
function nuevaSubcatSingle(){
  const v=(prompt('Nombre de la nueva subcategoría (ej: Frizz, Resequedad):')||'').trim();
  if(!v)return;
  if(!subcategorias.includes(v))subcategorias.push(v);
  actualizarSelectSubcats();
  const sel=g('single-subcat');if(sel)sel.value=v;
  guardarCategoriasFirebase();
  showToast('Subcategoría "'+v+'" agregada ✓','success');
}
async function guardarCategoriasFirebase(){
  try{await fdb.collection('config').doc('categorias').set({categorias,subcategorias});showToast('Guardado ✓','success')}
  catch(e){showToast('Error al guardar','error')}
}
async function cargarCategoriasFirebase(){
  try{
    const doc=await fdb.collection('config').doc('categorias').get();
    if(doc.exists){const d=doc.data();if(d.categorias?.length)categorias=d.categorias;if(d.subcategorias?.length)subcategorias=d.subcategorias;}
    renderCategorias();renderSubcategorias();actualizarSelectCats();actualizarSelectSubcats();
  }catch(e){renderCategorias();renderSubcategorias();actualizarSelectCats();actualizarSelectSubcats();}
}

// ══ CLASIFICACIÓN IA ══
// Palabras clave por subcategoría (para clasificación rápida sin IA)
const keywordsSubcat={
  'Caspa':['caspa','anticaspa','descamacion','descamación','hongo','malassezia','picazon cuero','picor cuero'],
  'Cabello graso':['graso','grasa','grasosa','seborrea','sebo','oleoso','exceso de grasa','raiz grasa'],
  'Caída del cabello':['caida','caída','anticaida','anticaída','crecimiento','fortalec','biotina','alopecia','debilit','fortificante','densidad'],
  'Cabello seco':['seco','reseco','hidrat','nutritiv','nutricion','nutrición','sequedad','resequedad'],
  'Puntas dañadas':['puntas','danad','dañad','quebradiz','maltrat','reparacion','reparación','reconstruc','keratina','queratina','tratamiento capilar'],
  'Piel seca':['piel seca','hidratante facial','hidratacion','hidratación','resequedad piel','crema hidratante'],
  'Acné':['acne','acné','espinilla','grano','imperfeccion','imperfección','poro','puntos negros','piel grasa facial','salicilico','salicílico'],
  'Manchas':['mancha','despigment','aclarant','aclarad','tono desigual','vitamina c','niacinamida','luminos']
};

function clasificarPorKeywords(p){
  const texto=((p.name||'')+' '+(p.desc||'')).toLowerCase();
  for(const [subcat,palabras] of Object.entries(keywordsSubcat)){
    if(!subcategorias.includes(subcat))continue;
    if(palabras.some(k=>texto.includes(k)))return subcat;
  }
  return null;
}

async function clasificarSubcatsIA(){
  const sin=products.filter(p=>!p.subcat&&(p.desc||p.name));
  if(!sin.length){showToast('Todos ya tienen subcategoría','success');return}
  const btn=g('btn-clasificar-ia');btn.disabled=true;btn.textContent='Clasificando...';
  const st=g('clasificar-status');st.style.display='block';st.style.background='#eef3fe';st.style.color='#2b6cb0';

  // PASO 1: Clasificación rápida por palabras clave (instantánea)
  st.textContent='Paso 1/2: Clasificando por palabras clave...';
  let okKeywords=0;
  const faltantes=[];
  for(const p of sin){
    const match=clasificarPorKeywords(p);
    if(match){p.subcat=match;await guardarProductoFirebase(p);okKeywords++;}
    else faltantes.push(p);
  }
  renderAdminTable();updateSubcatFilters();

  // PASO 2: IA solo para los que no se pudieron clasificar (en lotes)
  let okIA=0;
  if(faltantes.length){
    for(let i=0;i<faltantes.length;i++){
      const p=faltantes[i];
      st.textContent=`Paso 2/2: IA para los difíciles (${i+1}/${faltantes.length})...`;
      try{
        const res=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombre:`Clasifica en UNA de estas subcategorías: ${subcategorias.join(', ')}. Producto: "${p.name}". Descripción: "${p.desc||''}". Responde SOLO el nombre exacto.`,categoria:p.cat})});
        const data=await res.json();
        const r=(data.descripcion||'').trim();
        const match=subcategorias.find(s=>r.toLowerCase().includes(s.toLowerCase()));
        if(match){p.subcat=match;await guardarProductoFirebase(p);okIA++;renderAdminTable();}
      }catch(e){}
    }
  }

  renderAdminTable();updateSubcatFilters();
  btn.disabled=false;btn.textContent='🤖 Clasificar subcategorías con IA';
  st.style.background='#eafbf0';st.style.color='#276749';
  st.textContent=`✓ Listo: ${okKeywords} por palabras clave + ${okIA} por IA = ${okKeywords+okIA} clasificados. Corrige manualmente en la tabla si algo quedó mal.`;
}

// ══ COMENTARIOS ══
let selectedStar=5;
function selStar(n){selectedStar=n;document.querySelectorAll('#star-selector button').forEach(b=>{const s=parseInt(b.dataset.star);b.style.filter=s<=n?'none':'grayscale(1)';b.style.color=s<=n?'#C9A96E':'';});}
function comStatus(msg,tipo){const el=g('com-status');el.style.display='block';el.textContent=msg;el.style.background=tipo==='ok'?'#eafbf0':'#fff0f0';el.style.color=tipo==='ok'?'#276749':'#e53e3e';}
async function enviarComentario(){
  const nombre=g('com-nombre').value.trim(),texto=g('com-texto').value.trim();
  if(!nombre||!texto){comStatus('Completa nombre y comentario','err');return}
  try{
    await fdb.collection('comentarios').add({nombre:String(nombre).slice(0,60),ciudad:(g('com-ciudad').value.trim()||'Colombia').slice(0,60),texto:String(texto).slice(0,1000),estrellas:Math.min(5,Math.max(1,parseInt(selectedStar)||5)),fecha:new Date().toISOString(),aprobado:false});
    comStatus('✓ ¡Gracias! Tu comentario será publicado pronto.','ok');
    g('com-nombre').value='';g('com-ciudad').value='';g('com-texto').value='';selectedStar=5;selStar(5);
  }catch(e){comStatus('Error al enviar','err')}
}
async function cargarComentarios(){
  try{
    const snap=await fdb.collection('comentarios').where('aprobado','==',true).get();
    const coms=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
    const el=g('comentarios-grid');if(!el)return;
    if(!coms.length){el.innerHTML='<p style="grid-column:1/-1;text-align:center;color:var(--gray);font-size:14px">Sé la primera en comentar 🌸</p>';return}
    el.innerHTML=coms.map(c=>`<div style="background:var(--light);padding:24px;border-radius:8px;border:1px solid var(--border)"><div style="color:#C9A96E;font-size:16px;margin-bottom:10px">${'★'.repeat(Math.min(5,Math.max(1,parseInt(c.estrellas)||5)))}</div><p style="font-size:14px;line-height:1.7;margin-bottom:14px;font-style:italic">"${escHtml(c.texto)}"</p><div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;border-radius:50%;background:var(--primary-light);display:flex;align-items:center;justify-content:center">🌸</div><div><div style="font-weight:600;font-size:13px">${escHtml(c.nombre)}</div><div style="font-size:11px;color:var(--gray)">${escHtml(c.ciudad)}</div></div></div></div>`).join('');
  }catch(e){console.error(e)}
}
async function cargarComentariosAdmin(){
  try{
    const snap=await fdb.collection('comentarios').get();
    const coms=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
    g('admin-coms-count').textContent=`${coms.length} comentarios`;
    g('admin-coms-table').innerHTML=coms.length?coms.map(c=>{
      const btnAprobar=c.aprobado?'':'<button class="act-btn" onclick="aprobarComentario(\''+c.id+'\')">✓</button>';
      const estado=c.aprobado?'✓ Publicado':'⏳ Pendiente';
      const bg=c.aprobado?'#eafbf0':'#fff5f0';
      const col=c.aprobado?'#276749':'#e67e22';
      return '<tr><td style="font-weight:500">'+escHtml(c.nombre)+'</td><td style="font-size:12px;color:var(--gray)">'+escHtml(c.ciudad)+'</td><td style="color:#C9A96E">'+'★'.repeat(Math.min(5,Math.max(1,parseInt(c.estrellas)||5)))+'</td><td style="font-size:12px;max-width:200px">'+escHtml((c.texto||'').substring(0,60))+'...</td><td><span style="padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;background:'+bg+';color:'+col+'">'+estado+'</span></td><td style="display:flex;gap:6px">'+btnAprobar+'<button class="act-btn danger" onclick="borrarComentario(\''+c.id+'\')">🗑️</button></td></tr>';
    }).join(''):'<tr><td colspan="6" style="text-align:center;color:var(--gray);padding:20px">No hay comentarios</td></tr>';
  }catch(e){console.error(e)}
}
async function aprobarComentario(id){try{await fdb.collection('comentarios').doc(id).update({aprobado:true});showToast('Publicado ✓','success');cargarComentariosAdmin();cargarComentarios();}catch(e){showToast('Error','error')}}
async function borrarComentario(id){if(!confirm('¿Eliminar?'))return;try{await fdb.collection('comentarios').doc(id).delete();showToast('Eliminado','error');cargarComentariosAdmin();cargarComentarios();}catch(e){showToast('Error','error')}}

// ══ FALABELLA SELLER CENTER ══
// Botón "F" en cada producto → formulario → /api/falabella (las credenciales viven solo en Vercel).
// Lo usado se guarda en Firestore (colección "falabella") para que la próxima vez el formulario se llene solo.
const FALA_PROHIBIDAS=/\b(curar|cura|curan|cura[s]?|curaci[oó]n|curativ[oa]s?|curará|sanar|sanaci[oó]n)\b/gi;
let _falaCats=null, _falaEntorno=null, _falaAttrs=[], _falaMarcaOk=false, _falaProd=null, _falaGuardado=null, _falaT=null;
async function falaLlamar(accion,datos){
  const u=window.firebase&&firebase.auth&&firebase.auth().currentUser;
  if(!u) return {ok:false,mensaje:'Inicia sesión en el panel con tu cuenta de administrador.'};
  let tk=''; try{ tk=await u.getIdToken(); }catch(e){ return {ok:false,mensaje:'Tu sesión expiró. Vuelve a entrar al panel.'}; }
  try{
    const r=await fetch('/api/falabella',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tk},body:JSON.stringify(Object.assign({accion},datos||{}))});
    const d=await r.json().catch(()=>({ok:false,mensaje:'Respuesta no válida del servidor ('+r.status+').'}));
    if(d&&d.entorno) _falaEntorno=d.entorno;
    return d;
  }catch(e){ return {ok:false,mensaje:'Sin conexión. Revisa tu internet e intenta de nuevo.'}; }
}
const falaEsProd=()=>_falaEntorno==='production';
function falaBadge(){
  if(!_falaEntorno) return '';
  return falaEsProd()
    ? '<span style="background:#ffe3e3;color:#b42318;font-size:11px;font-weight:700;padding:4px 10px;border-radius:20px">🔴 PRODUCCIÓN · publica de verdad</span>'
    : '<span style="background:#eef7d6;color:#4a6b00;font-size:11px;font-weight:700;padding:4px 10px;border-radius:20px">🧪 Modo pruebas (staging)</span>';
}
// Texto con viñetas "- " → HTML sencillo para Falabella
function falaTextoAHtml(t){
  return String(t||'').replace(/\r/g,'').split(/\n\s*\n/).map(bloque=>{
    const lineas=bloque.split('\n').map(x=>x.trim()).filter(Boolean); if(!lineas.length) return '';
    let html='', items=[];
    const cerrar=()=>{ if(items.length){ html+='<ul>'+items.map(i=>'<li>'+escHtml(i)+'</li>').join('')+'</ul>'; items=[]; } };
    lineas.forEach(l=>{
      if(/^[-•*]\s+/.test(l)) items.push(l.replace(/^[-•*]\s+/,''));
      else { cerrar(); html+=/:$/.test(l)&&l.length<60?'<p><strong>'+escHtml(l)+'</strong></p>':'<p>'+escHtml(l)+'</p>'; }
    });
    cerrar(); return html;
  }).join('');
}
const falaInput='width:100%;padding:9px 11px;border:1px solid var(--border);border-radius:10px;font-size:13px;font-family:var(--sans);box-sizing:border-box';
const falaLbl='display:block;font-size:11.5px;font-weight:700;color:#555;margin:10px 0 4px';

async function abrirFalabella(id){
  const p=products.find(x=>x.id===id); if(!p) return;
  _falaProd=p; _falaAttrs=[]; _falaMarcaOk=false; _falaGuardado=null;
  let ov=g('fala-modal'); if(ov) ov.remove();
  ov=document.createElement('div'); ov.id='fala-modal';
  ov.style.cssText='position:fixed;inset:0;background:rgba(26,26,26,.45);backdrop-filter:blur(4px);z-index:820;display:flex;align-items:center;justify-content:center;padding:14px';
  ov.innerHTML=`<div style="background:#fff;border-radius:20px;width:100%;max-width:680px;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)">
    <div style="padding:18px 22px 12px;border-bottom:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:17px"><span style="background:#aad500;color:#1a1a1a;border-radius:6px;padding:1px 7px;margin-right:6px">F</span>Subir a Falabella</b><button onclick="g('fala-modal').remove()" style="border:none;background:#f3efed;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:18px">×</button></div>
      <div id="fl-badge" style="margin-top:8px;min-height:22px;font-size:12px;color:var(--gray)">Conectando con Falabella…</div>
    </div>
    <div id="fl-cuerpo" style="overflow-y:auto;padding:4px 22px 16px;flex:1">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div><label style="${falaLbl}">SKU</label><input id="fl-sku" style="${falaInput}"></div>
        <div><label style="${falaLbl}">EAN / código de barras <span style="font-weight:400;color:var(--gray)">(opcional, solo números)</span></label><input id="fl-ean" inputmode="numeric" placeholder="Vacío si no tiene" style="${falaInput}"></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div><label style="${falaLbl}">Stock</label><input id="fl-stock" type="number" min="0" style="${falaInput}"></div>
        <div><label style="${falaLbl}">Variación <span style="font-weight:400;color:var(--gray)">(si no tiene: Única)</span></label><input id="fl-variacion" placeholder="Única" style="${falaInput}"></div>
      </div>
      <label style="${falaLbl}">Nombre del producto</label><input id="fl-nombre" maxlength="200" style="${falaInput}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div><label style="${falaLbl}">Precio (COP)</label><input id="fl-precio" type="number" min="0" style="${falaInput}"></div>
        <div><label style="${falaLbl}">IVA %</label><input id="fl-iva" type="number" min="0" max="100" value="19" style="${falaInput}"></div>
      </div>
      <label style="${falaLbl}">Marca</label>
      <input id="fl-marca" placeholder="Escribe para buscar en Falabella…" oninput="falaBuscarMarca()" autocomplete="off" style="${falaInput}">
      <div style="font-size:11.5px;color:var(--gray);margin-top:4px">¿Sin marca? <a href="#" onclick="g('fl-marca').value='Genérico';falaBuscarMarca();return false" style="color:var(--primary)">Buscar "Genérico"</a></div>
      <div id="fl-marcas" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"></div>
      <label style="${falaLbl}">Categoría de Falabella</label>
      <div id="fl-cat-sel" style="font-size:12.5px;margin-bottom:6px;color:var(--gray)">Ninguna elegida</div>
      <input id="fl-cat-buscar" placeholder="🔍 Busca: shampoo, plancha, crema…" oninput="falaFiltrarCats()" autocomplete="off" style="${falaInput}">
      <div id="fl-cats" style="max-height:170px;overflow-y:auto;margin-top:6px;border:1px solid var(--border);border-radius:10px;display:none"></div>
      <div id="fl-attrs"></div>
      <div style="${falaLbl}">Paquete (medidas en cm, peso en kg)</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        <input id="fl-alto" type="number" min="1" placeholder="Alto" title="Alto (cm)" style="${falaInput}">
        <input id="fl-ancho" type="number" min="1" placeholder="Ancho" title="Ancho (cm)" style="${falaInput}">
        <input id="fl-largo" type="number" min="1" placeholder="Largo" title="Largo (cm)" style="${falaInput}">
        <input id="fl-peso" type="number" min="0" step="0.01" placeholder="Peso" title="Peso (kg)" style="${falaInput}">
      </div>
      <label style="display:flex;gap:8px;align-items:flex-start;margin:14px 0 4px;font-size:12.5px;cursor:pointer;background:#f7f7f2;border-radius:10px;padding:10px 12px"><input type="checkbox" id="fl-oculto" checked style="margin-top:2px;accent-color:#4a6b00"> <span><b>Crear oculto (inactivo)</b> — se crea en Falabella pero nadie lo ve ni lo compra hasta que lo actives en Seller Center. Recomendado para probar.</span></label>
      <label style="${falaLbl}">Fotos (un link https por línea, máximo 8 · JPG o PNG, de 500 a 2000 px)</label>
      <textarea id="fl-fotos" rows="3" oninput="falaVerFotos()" style="${falaInput};resize:vertical"></textarea>
      <div id="fl-fotos-ver" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:10px">
        <label style="${falaLbl};margin:0">Descripción (las líneas que empiezan con "- " salen como viñetas)</label>
        <button type="button" id="fl-ia" onclick="falaDescripcionIA()" class="a-btn-outline" style="font-size:12px;padding:7px 12px;white-space:nowrap">✨ Generar descripción con IA</button>
      </div>
      <textarea id="fl-desc" rows="9" style="${falaInput};resize:vertical;margin-top:6px"></textarea>
    </div>
    <div id="fl-pie" style="padding:14px 22px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px">
      <button class="a-btn-outline" onclick="g('fala-modal').remove()">Cancelar</button>
      <button class="a-btn" onclick="falaRevisar()" style="background:#1a1a1a">Revisar y enviar →</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  // Datos base desde el inventario de la tienda
  const m=estimarMedidas(p);
  g('fl-sku').value=String(p.sku||'').trim()||('ART-'+p.id);
  g('fl-ean').value=/^\d{8,18}$/.test(String(p.ean||p.codigoBarras||p.sku||'').trim())?String(p.ean||p.codigoBarras||p.sku).trim():'';
  g('fl-variacion').value=(p.tamanos&&p.tamanos.length===1&&p.tamanos[0].t)||'Única';
  g('fl-nombre').value=p.name||'';
  g('fl-precio').value=Number(p.price)||'';
  g('fl-stock').value=typeof p.cantidad==='number'?Math.max(0,p.cantidad):0;
  g('fl-alto').value=m.alto; g('fl-ancho').value=m.ancho; g('fl-largo').value=m.largo; g('fl-peso').value=PESO_VTEX_KG;
  g('fl-marca').value=p.brand||'';
  g('fl-fotos').value=((p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[])).filter(u=>/^https:\/\//i.test(u)).slice(0,8).join('\n');
  g('fl-desc').value=(p.textos&&p.textos.falabella)||_txtPlano(p.desc);
  falaVerFotos();
  // Lo que se usó la vez anterior (marca, categoría, atributos, medidas, fotos, descripción)
  try{ const d=await fdb.collection('falabella').doc(String(p.id)).get(); if(d.exists) _falaGuardado=d.data(); }catch(e){}
  const s=_falaGuardado;
  if(s&&g('fala-modal')){
    if(s.sku) g('fl-sku').value=s.sku;
    if(s.ean!=null) g('fl-ean').value=s.ean;
    if(s.variacion) g('fl-variacion').value=s.variacion;
    if(s.marca){ g('fl-marca').value=s.marca; _falaMarcaOk=true; }
    ['alto','ancho','largo','peso','iva'].forEach(k=>{ if(s[k]!=null&&s[k]!=='') g('fl-'+k).value=s[k]; });
    if(s.fotos&&s.fotos.length){ g('fl-fotos').value=s.fotos.join('\n'); falaVerFotos(); }
    if(s.descripcion) g('fl-desc').value=s.descripcion;
  }
  const est=await falaLlamar('Estado');
  if(!g('fala-modal')) return;
  if(!est.ok||!est.configurado){ g('fl-badge').innerHTML='<span style="color:#b42318">⚠️ '+escHtml(est.mensaje||'Faltan las credenciales de Falabella en Vercel.')+'</span>'; return; }
  g('fl-badge').innerHTML=falaBadge()+(s&&s.feedId?' <span style="font-size:11.5px;color:var(--gray);margin-left:6px">Ya se envió el '+escHtml(s.fecha?new Date(s.fecha).toLocaleDateString('es-CO'):'')+' · se llenó con esos datos</span>':'');
  falaCargarCats(s&&s.categoriaId?{id:s.categoriaId,ruta:s.categoriaRuta}:null);
  if(!_falaMarcaOk&&g('fl-marca').value) falaBuscarMarca();
}
function falaVerFotos(){
  const urls=String(g('fl-fotos').value||'').split(/\s+/).filter(Boolean);
  g('fl-fotos-ver').innerHTML=urls.slice(0,8).map(u=>/^https:\/\//i.test(u)
    ?`<img src="${escHtml(u)}" style="width:54px;height:54px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" onerror="this.style.outline='2px solid #e53e3e'">`
    :`<span style="font-size:11px;color:#b42318">⚠️ no es https</span>`).join('')+(urls.length>8?'<span style="font-size:11px;color:#b42318">Solo se envían 8</span>':'');
}
function falaBuscarMarca(){
  _falaMarcaOk=false; clearTimeout(_falaT);
  const q=g('fl-marca').value.trim(); const box=g('fl-marcas');
  if(q.length<2){ box.innerHTML=''; return; }
  box.innerHTML='<span style="font-size:12px;color:var(--gray)">Buscando…</span>';
  _falaT=setTimeout(async()=>{
    const r=await falaLlamar('GetBrands',{q});
    if(!g('fl-marcas')||g('fl-marca').value.trim()!==q) return;
    if(!r.ok){ box.innerHTML='<span style="font-size:12px;color:#b42318;width:100%">'+escHtml(r.mensaje||'No se pudieron traer las marcas')+'</span>'+`<button type="button" data-n="${escHtml(q)}" onclick="falaElegirMarca(this.dataset.n,true)" style="border:1px dashed #8a6d00;background:#fff8e1;border-radius:20px;padding:5px 11px;font-size:12px;cursor:pointer">Usar "${escHtml(q)}" así</button>`; return; }
    const exacta=r.marcas.find(m=>m.nombre.toLowerCase()===q.toLowerCase());
    if(exacta){ _falaMarcaOk=true; g('fl-marca').value=exacta.nombre; }
    box.innerHTML=r.marcas.length
      ? r.marcas.slice(0,15).map(m=>`<button type="button" data-n="${escHtml(m.nombre)}" onclick="falaElegirMarca(this.dataset.n)" style="border:1px solid ${exacta&&m===exacta?'#4a6b00':'var(--border)'};background:${exacta&&m===exacta?'#eef7d6':'#fff'};border-radius:20px;padding:5px 11px;font-size:12px;cursor:pointer">${escHtml(m.nombre)}</button>`).join('')
      : '<span style="font-size:12px;color:#b42318;width:100%">No la encontré en la lista de Falabella. Prueba con otro nombre (ej. Genérico) o úsala así.</span>'+`<button type="button" data-n="${escHtml(q)}" onclick="falaElegirMarca(this.dataset.n,true)" style="border:1px dashed #8a6d00;background:#fff8e1;border-radius:20px;padding:5px 11px;font-size:12px;cursor:pointer">Usar "${escHtml(q)}" así</button>`;
  },380);
}
function falaElegirMarca(n,manual){ g('fl-marca').value=n; _falaMarcaOk=true; g('fl-marcas').innerHTML=manual?`<span style="font-size:12px;color:#8a6d00">✓ ${escHtml(n)} (escrita a mano: si Falabella no la reconoce, te lo dirá en "Falabella - Estado")</span>`:`<span style="font-size:12px;color:#4a6b00">✓ ${escHtml(n)}</span>`; }
async function falaCargarCats(previa){
  if(!_falaCats){
    g('fl-cat-sel').textContent='Cargando categorías de Falabella…';
    const r=await falaLlamar('GetCategoryTree');
    if(!g('fala-modal')) return;
    if(!r.ok){ g('fl-cat-sel').innerHTML='<span style="color:#b42318">'+escHtml(r.mensaje||'No se pudieron traer las categorías')+'</span>'; return; }
    _falaCats=r.categorias.filter(c=>c.hoja&&c.id);
  }
  g('fl-cat-sel').textContent='Ninguna elegida';
  if(previa&&previa.id) falaElegirCat(previa.id,previa.ruta);
  else { const p=_falaProd; g('fl-cat-buscar').value=String((p&&(p.subcat||p.cat))||'').split(/\s+/)[0]||''; falaFiltrarCats(); }
}
function falaFiltrarCats(){
  const box=g('fl-cats'); if(!_falaCats){ return; }
  const n=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const pal=n(g('fl-cat-buscar').value).split(/\s+/).filter(w=>w.length>1);
  if(!pal.length){ box.style.display='none'; return; }
  const res=_falaCats.filter(c=>{ const r=n(c.ruta); return pal.every(w=>r.includes(w)); }).slice(0,40);
  box.style.display='block';
  box.innerHTML=res.length?res.map(c=>`<div data-id="${escHtml(c.id)}" data-r="${escHtml(c.ruta)}" onclick="falaElegirCat(this.dataset.id,this.dataset.r)" style="padding:8px 11px;font-size:12.5px;cursor:pointer;border-bottom:1px solid #f3efed" onmouseover="this.style.background='#f7f7f2'" onmouseout="this.style.background=''">${escHtml(c.ruta)}</div>`).join('')
    :'<div style="padding:10px;font-size:12.5px;color:var(--gray)">Sin resultados. Prueba con otra palabra.</div>';
}
async function falaElegirCat(id,ruta){
  g('fl-cat-sel').innerHTML=`<b style="color:#1a1a1a">✓ ${escHtml(ruta||id)}</b>`; g('fl-cat-sel').dataset.id=id; g('fl-cat-sel').dataset.ruta=ruta||'';
  g('fl-cats').style.display='none'; g('fl-cat-buscar').value='';
  const box=g('fl-attrs'); box.innerHTML='<div style="font-size:12px;color:var(--gray);margin-top:10px">Cargando atributos de la categoría…</div>';
  const r=await falaLlamar('GetCategoryAttributes',{categoria:id});
  if(!g('fala-modal')||g('fl-cat-sel').dataset.id!==id) return;
  if(!r.ok){ box.innerHTML='<div style="font-size:12px;color:#b42318;margin-top:10px">'+escHtml(r.mensaje||'No se pudieron traer los atributos')+'</div>'; return; }
  _falaAttrs=r.atributos.filter(a=>!/^variation$/i.test(a.nombre));
  const previos=(_falaGuardado&&_falaGuardado.categoriaId===id&&_falaGuardado.atributos)||{};
  const campo=(a,i)=>{
    const val=previos[a.nombre]!=null?previos[a.nombre]:(a.opciones.length&&/condition/i.test(a.nombre)?(a.opciones.find(o=>/nuevo|new/i.test(o))||''):'');
    const ayuda=a.descripcion||a.ejemplo?`<div style="font-size:10.5px;color:var(--gray);margin-top:2px">${escHtml(a.descripcion||'')}${a.ejemplo?' · Ej: '+escHtml(a.ejemplo):''}</div>`:'';
    const ctrl=a.opciones.length
      ? `<select id="fla-${i}" style="${falaInput}"><option value="">— Elige —</option>${a.opciones.map(o=>`<option ${o===val?'selected':''}>${escHtml(o)}</option>`).join('')}</select>`
      : `<input id="fla-${i}" value="${escHtml(val)}" style="${falaInput}">`;
    return `<label style="${falaLbl}">${escHtml(a.etiqueta)}${a.obligatorio?' <span style="color:#b42318">*</span>':''}</label>${ctrl}${ayuda}`;
  };
  const obl=_falaAttrs.map((a,i)=>[a,i]).filter(([a])=>a.obligatorio), opc=_falaAttrs.map((a,i)=>[a,i]).filter(([a])=>!a.obligatorio);
  box.innerHTML=(obl.length?`<div style="${falaLbl};font-size:12.5px;color:#1a1a1a;margin-top:14px">Atributos obligatorios de esta categoría</div>`+obl.map(([a,i])=>campo(a,i)).join(''):'<div style="font-size:12px;color:#4a6b00;margin-top:10px">✓ Esta categoría no pide atributos obligatorios extra.</div>')
    +(opc.length?`<details style="margin-top:12px"><summary style="cursor:pointer;font-size:12.5px;color:var(--primary)">Atributos opcionales (${opc.length}) — ayudan a que te encuentren</summary>${opc.map(([a,i])=>campo(a,i)).join('')}</details>`:'');
}
async function falaDescripcionIA(){
  const b=g('fl-ia'); const p=_falaProd; if(!p) return;
  b.disabled=true; b.textContent='✨ Escribiendo…';
  try{
    const r=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modo:'falabella',nombre:g('fl-nombre').value||p.name,categoria:g('fl-cat-sel').dataset.ruta||[p.cat,p.subcat].filter(Boolean).join(' > '),texto:[p.brand?'Marca: '+p.brand:'',_txtPlano(p.desc)].filter(Boolean).join('\n')})});
    const d=await r.json().catch(()=>({}));
    if(d.descripcion){ g('fl-desc').value=d.descripcion; showToast('Descripción lista ✓ Revísala antes de enviar','success'); }
    else showToast('La IA no respondió. Intenta de nuevo.','error');
  }catch(e){ showToast('Sin conexión con la IA','error'); }
  if(g('fl-ia')){ b.disabled=false; b.textContent='✨ Generar descripción con IA'; }
}
function falaDatos(){
  const atributos=_falaAttrs.map((a,i)=>({nombre:a.nombre,etiqueta:a.etiqueta,obligatorio:a.obligatorio,sistema:a.sistema,valor:(g('fla-'+i)||{}).value||''}));
  const fotos=String(g('fl-fotos').value||'').split(/\s+/).filter(u=>/^https:\/\//i.test(u)).slice(0,8);
  const desc=g('fl-desc').value.trim();
  return { sku:g('fl-sku').value.trim(), ean:g('fl-ean').value.trim(), variacion:g('fl-variacion').value.trim()||'Única', nombre:g('fl-nombre').value.trim(), precio:Number(g('fl-precio').value), stock:Number(g('fl-stock').value),
    iva:g('fl-iva').value, marca:g('fl-marca').value.trim(), categoriaId:g('fl-cat-sel').dataset.id||'', categoriaRuta:g('fl-cat-sel').dataset.ruta||'',
    alto:Number(g('fl-alto').value), ancho:Number(g('fl-ancho').value), largo:Number(g('fl-largo').value), peso:Number(g('fl-peso').value),
    atributos, fotos, descripcion:desc, descripcionHtml:falaTextoAHtml(desc), activo:!(g('fl-oculto')&&g('fl-oculto').checked) };
}
function falaRevisar(){
  const d=falaDatos(), f=[];
  if(!/^[A-Za-z0-9._-]{2,60}$/.test(d.sku)) f.push('SKU (solo letras, números, punto o guion)');
  if(d.ean&&!/^\d{1,18}$/.test(d.ean)) f.push('EAN (solo números o déjalo vacío)');
  if(d.nombre.length<3) f.push('nombre');
  if(!(d.precio>0)) f.push('precio');
  if(!(d.stock>=0)) f.push('stock');
  if(!d.marca||!_falaMarcaOk) f.push('marca (elígela de la lista o toca "Usar así")');
  if(!d.categoriaId) f.push('categoría');
  ['alto','ancho','largo'].forEach(k=>{ if(!(d[k]>=1)) f.push(k); });
  if(!(d.peso>0)) f.push('peso');
  if(d.descripcion.length<6) f.push('descripción');
  d.atributos.filter(a=>a.obligatorio&&!String(a.valor).trim()).forEach(a=>f.push('"'+a.etiqueta+'"'));
  if(f.length){ showToast('Falta: '+f.join(', '),'error'); return; }
  // Palabras que Falabella rechaza en productos de belleza (promesas médicas)
  const texto=[d.nombre,d.descripcion,d.variacion].concat(d.atributos.map(x=>x.valor)).join(' ');
  const prohibidas=(texto.match(FALA_PROHIBIDAS)||[]).map(w=>w.toLowerCase());
  if(prohibidas.length){ showToast('Falabella no permite la palabra "'+[...new Set(prohibidas)].join('", "')+'". Cámbiala (ej: "ayuda a mejorar", "cuida") y vuelve a intentar.','error'); return; }
  const fila=(k,v)=>`<tr><td style="padding:5px 8px;color:var(--gray);font-size:12px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:5px 8px;font-size:12.5px">${v}</td></tr>`;
  const attrs=d.atributos.filter(a=>String(a.valor).trim());
  g('fl-cuerpo').style.display='none';
  let rs=g('fl-resumen'); if(!rs){ rs=document.createElement('div'); rs.id='fl-resumen'; rs.style.cssText='overflow-y:auto;padding:14px 22px;flex:1'; g('fl-cuerpo').after(rs); }
  rs.style.display='block';
  rs.innerHTML=`<div style="font-weight:700;margin-bottom:8px">Revisa antes de enviar</div>
    ${falaEsProd()?'<div style="background:#ffe3e3;color:#b42318;border-radius:10px;padding:10px 12px;font-size:12.5px;font-weight:600;margin-bottom:10px">🔴 Estás en PRODUCCIÓN: el producto se crea de verdad en Falabella y no se puede deshacer desde aquí.</div>':'<div style="background:#eef7d6;color:#4a6b00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">🧪 Modo pruebas: se envía al ambiente de pruebas de Falabella, no se publica en la tienda real.</div>'}
    <table style="width:100%;border-collapse:collapse">
      ${fila('SKU',escHtml(d.sku))}${fila('EAN',d.ean?escHtml(d.ean):'<span style="color:var(--gray)">No se envía</span>')}${fila('Variación',escHtml(d.variacion))}${fila('Nombre',escHtml(d.nombre))}${fila('Marca',escHtml(d.marca))}${fila('Categoría',escHtml(d.categoriaRuta))}
      ${fila('Precio','$'+d.precio.toLocaleString('es-CO')+' · IVA '+escHtml(d.iva)+'%')}${fila('Stock',d.stock)}
      ${fila('Visibilidad',d.activo?'<b style="color:#b42318">Activo: visible y a la venta</b>':'<b style="color:#4a6b00">Oculto (inactivo): nadie lo ve hasta que lo actives</b>')}
      ${fila('Paquete',d.alto+' × '+d.ancho+' × '+d.largo+' cm · '+d.peso+' kg')}
      ${fila('Atributos',attrs.length?attrs.map(a=>escHtml(a.etiqueta)+': <b>'+escHtml(a.valor)+'</b>').join('<br>'):'—')}
      ${fila('Fotos',d.fotos.length?d.fotos.map(u=>`<img src="${escHtml(u)}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;margin:0 4px 4px 0">`).join(''):'<span style="color:#b42318">Sin fotos (Falabella las exige para publicar)</span>')}
    </table>
    <div style="font-size:12px;color:var(--gray);margin:12px 0 4px">Descripción</div>
    <div style="font-size:12.5px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;max-height:180px;overflow-y:auto">${d.descripcionHtml.replace(/<ul>/g,'<ul style="padding-left:20px;margin:4px 0;list-style:disc">')}</div>`;
  g('fl-pie').innerHTML=`<button class="a-btn-outline" onclick="falaVolver()">← Corregir</button>
    <button class="a-btn" id="fl-enviar" onclick="falaEnviar()" style="background:${falaEsProd()?'#b42318':'#1a1a1a'}">✅ Confirmar y enviar</button>`;
}
function falaVolver(){
  g('fl-resumen').style.display='none'; g('fl-cuerpo').style.display='';
  g('fl-pie').innerHTML=`<button class="a-btn-outline" onclick="g('fala-modal').remove()">Cancelar</button><button class="a-btn" onclick="falaRevisar()" style="background:#1a1a1a">Revisar y enviar →</button>`;
}
async function falaGuardar(p,d,extra){
  const atributos={}; d.atributos.forEach(a=>{ if(String(a.valor).trim()) atributos[a.nombre]=a.valor; });
  const doc=Object.assign({ productoId:p.id, nombre:d.nombre, sku:d.sku, ean:d.ean, variacion:d.variacion, marca:d.marca, categoriaId:d.categoriaId, categoriaRuta:d.categoriaRuta,
    atributos, fotos:d.fotos, descripcion:d.descripcion, alto:d.alto, ancho:d.ancho, largo:d.largo, peso:d.peso, iva:d.iva,
    precio:d.precio, stock:d.stock, activo:d.activo, entorno:_falaEntorno||'staging', fecha:new Date().toISOString() }, extra||{});
  try{ await fdb.collection('falabella').doc(String(p.id)).set(doc,{merge:true}); }catch(e){ console.warn('falabella guardar',e); }
}
// Falabella solo acepta JPG/PNG de 500x500 a 2000x2000 px. Muchas fotos de la tienda son WebP, pequeñas o muy
// anchas, y por eso se "rompen". Aquí cada foto se convierte a JPG cuadrado de 1000x1000 con fondo blanco
// y se guarda en tu Firebase (falabella/...), que es un link estable que Falabella sí puede descargar.
async function falaPrepararFotos(sku,fotos,avance){
  const listas=[], fallos=[];
  const base='falabella/'+String(sku).replace(/[^A-Za-z0-9._-]/g,'_')+'-'+Date.now().toString(36);
  for(let i=0;i<fotos.length;i++){
    if(avance) avance(i+1,fotos.length);
    try{
      const src='https://images.weserv.nl/?url='+encodeURIComponent(fotos[i])+'&w=1000&h=1000&fit=contain&cbg=white&bg=white&output=jpg&q=90';
      const r=await fetch(src); if(!r.ok) throw new Error('HTTP '+r.status);
      const blob=await r.blob(); if(!/image\/jpe?g/i.test(blob.type)||blob.size<3000) throw new Error('no es imagen');
      const nombre=base+'-'+(i+1)+'.jpg';
      await firebase.storage().ref().child(nombre).put(blob,{contentType:'image/jpeg',cacheControl:'public,max-age=31536000'});
      listas.push('https://firebasestorage.googleapis.com/v0/b/'+firebaseConfig.storageBucket+'/o/'+encodeURIComponent(nombre)+'?alt=media');
    }catch(e){ console.warn('foto falabella',fotos[i],e); fallos.push(i+1); }
  }
  return {fotos:listas,fallos};
}
// Espera a que Falabella termine de procesar el producto (las fotos solo se pueden poner a un producto que ya existe)
async function falaEsperarFeed(feedId,avance){
  const fin=Date.now()+150000;
  while(Date.now()<fin){
    await new Promise(r=>setTimeout(r,9000));
    const r=await falaLlamar('FeedStatus',{feedId});
    if(r.ok&&r.feed){
      if(avance) avance(r.feed);
      if(['Finished','Error','Canceled'].includes(r.feed.estado)) return r.feed;
    }
  }
  return null; // sigue procesando
}
async function falaSubirFotos(sku,fotos,b){
  const prep=await falaPrepararFotos(sku,fotos,(n,t)=>{ if(b) b.textContent='Preparando fotos '+n+'/'+t+'…'; });
  if(!prep.fotos.length) return {ok:false,mensaje:'Ninguna foto se pudo preparar. Revisa que los links abran en el navegador.'};
  if(b) b.textContent='Enviando fotos…';
  const ri=await falaLlamar('Image',{sku,fotos:prep.fotos});
  return Object.assign(ri,{preparadas:prep.fotos,fallos:prep.fallos});
}
async function falaEnviar(){
  const p=_falaProd, d=falaDatos(); const b=g('fl-enviar');
  if(falaEsProd()&&!confirm(d.activo?'¿Publicar "'+d.nombre+'" en Falabella PRODUCCIÓN, visible y a la venta? No se puede deshacer desde aquí.':'¿Crear "'+d.nombre+'" en Falabella como OCULTO (inactivo)? No se verá hasta que lo actives en Seller Center.')) return;
  b.disabled=true; b.textContent='Enviando producto…';
  const r=await falaLlamar('ProductCreate',{producto:d});
  if(!r.ok){
    b.disabled=false; b.textContent='✅ Confirmar y enviar';
    const det=(r.detalle||[]).map(x=>'• '+(x.campo?x.campo+': ':'')+x.mensaje).join('<br>');
    g('fl-resumen').insertAdjacentHTML('afterbegin',`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">${r.limite?'⏳ ':'❌ '}${escHtml(r.mensaje||'Falabella no aceptó el producto.')}${det?'<br>'+det:''}</div>`);
    return;
  }
  await falaGuardar(p,d,{feedId:r.feedId,estado:'Enviado',errores:[],fotosPendientes:d.fotos.length>0});
  if(!d.fotos.length){ g('fala-modal').remove(); showToast('Enviado a Falabella ✓ (sin fotos). Revisa "Falabella - Estado".','success'); return; }
  // 1) Esperar a que Falabella cree el producto  2) recién ahí mandar las fotos
  b.textContent='Falabella está creando el producto… (hasta 2 min)';
  const feed=await falaEsperarFeed(r.feedId,f=>{ if(g('fl-enviar')) b.textContent='Falabella está creando el producto… ('+(f.procesados||0)+'/'+(f.total||1)+')'; });
  if(!g('fala-modal')) return;
  if(!feed){
    g('fala-modal').remove();
    showToast('Producto enviado ✓. Falabella aún lo está procesando: en unos minutos ve a "Falabella - Estado" y toca 📷 Enviar fotos.','success');
    return;
  }
  if(feed.fallidos||feed.estado!=='Finished'){
    const errores=(feed.errores||[]).map(e=>e.mensaje);
    await falaGuardar(p,d,{estado:'Con errores',errores,resumen:feed.resumen});
    b.disabled=false; b.textContent='✅ Confirmar y enviar';
    g('fl-resumen').insertAdjacentHTML('afterbegin',`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">❌ Falabella rechazó el producto, así que no se enviaron las fotos.<br>${errores.map(e=>'• '+escHtml(e)).join('<br>')||escHtml(feed.resumen||'')}</div>`);
    g('fl-resumen').scrollTop=0;
    return;
  }
  const ri=await falaSubirFotos(d.sku,d.fotos,b);
  let msgFotos;
  if(ri.ok){
    await falaGuardar(p,d,{feedFotos:ri.feedId,fotosPendientes:false,fotosFalabella:ri.preparadas,estado:'Enviado'});
    msgFotos=' y '+ri.fotos+' foto(s)'+(ri.fallos.length?' (la foto '+ri.fallos.join(', ')+' no se pudo preparar)':'');
  } else msgFotos='. Las fotos quedaron pendientes: '+(ri.limite?'Falabella pide esperar unos minutos entre envíos. ':escHtml(ri.mensaje||'')+' ')+'Envíalas desde "Falabella - Estado" con 📷.';
  g('fala-modal').remove();
  showToast('Enviado a Falabella ✓ producto'+msgFotos+'. Revisa el resultado en "Falabella - Estado" en unos minutos.','success');
}

// ── Pestaña "Falabella - Estado" ──
function falaColorEstado(e){ return /Publicado|Terminado|✅/.test(e)?['#eafbf0','#276749']:/error|Error|Cancel/i.test(e)?['#fff0f0','#c53030']:['#fff8e1','#8a6d00']; }
async function cargarFalabellaEstado(){
  const box=g('fala-estado'); if(!box) return;
  box.innerHTML='<div style="color:var(--gray);font-size:13px;padding:10px 0">Cargando…</div>';
  const est=await falaLlamar('Estado');
  g('fala-entorno').innerHTML=est.ok?(falaBadge()+(est.configurado?'':' <span style="color:#b42318;font-size:12px">⚠️ Faltan FALABELLA_USER_ID / FALABELLA_API_KEY en Vercel</span>')):'<span style="color:#b42318;font-size:12px">'+escHtml(est.mensaje||'')+'</span>';
  let enviados=[]; try{ const s=await fdb.collection('falabella').get(); s.forEach(d=>enviados.push(Object.assign({_id:d.id},d.data()))); }catch(e){}
  enviados.sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||'')));
  const fl=est.ok&&est.configurado?await falaLlamar('FeedList'):{ok:false,feeds:[]};
  const chip=e=>{ const c=falaColorEstado(e); return `<span style="font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:20px;background:${c[0]};color:${c[1]}">${escHtml(e)}</span>`; };
  box.innerHTML=`<div style="font-weight:700;margin:6px 0 10px">Tus productos enviados (${enviados.length})</div>
    ${enviados.length?enviados.map(x=>`<div style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><b style="font-size:13.5px">${escHtml(x.nombre||'')}</b><div style="font-size:11.5px;color:var(--gray)">SKU ${escHtml(x.sku||'')} · ${escHtml(x.fecha?new Date(x.fecha).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'}):'')} · ${x.entorno==='production'?'producción':'pruebas'}${x.activo===false?' · oculto':''}</div></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${chip(x.estado||'Enviado')}
          <button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(x._id)}" onclick="falaRevisarProducto(this.dataset.id)">🔎 Revisar</button>
          ${(x.fotos||[]).length?`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px;${x.fotosPendientes?'border-color:#b42318;color:#b42318':''}" data-id="${escHtml(x._id)}" onclick="falaReenviarFotos(this.dataset.id)" title="Convierte las fotos a JPG 1000x1000 y las vuelve a mandar">📷 ${x.fotosPendientes?'Enviar fotos':'Reenviar fotos'}</button>`:''}</div>
      </div>
      ${x.resumen?`<div style="font-size:12.5px;margin-top:8px">${escHtml(x.resumen)}</div>`:''}
      ${(x.errores||[]).length?`<div style="font-size:12px;color:#c53030;margin-top:6px">${x.errores.map(e=>'• '+escHtml(e)).join('<br>')}</div>`:''}
    </div>`).join(''):'<div style="font-size:13px;color:var(--gray)">Aún no has enviado productos. Ve a Productos y toca el botón <b>F</b> de un producto.</div>'}
    <div style="font-weight:700;margin:22px 0 10px">Últimos envíos en Falabella</div>
    ${!fl.ok?`<div style="font-size:13px;color:#b42318">${escHtml(fl.mensaje||'No se pudo consultar.')}</div>`
      :(fl.feeds.length?fl.feeds.map(f=>`<div style="border:1px solid var(--border);border-radius:12px;padding:10px 14px;margin-bottom:6px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><b style="font-size:13px">${escHtml(f.accionEs)}</b> <span style="font-size:11.5px;color:var(--gray)">${escHtml(String(f.creado).slice(0,16))} · ${f.total} registro(s)${f.fallidos?' · '+f.fallidos+' con error':''}</span>
          <div style="font-size:12px;margin-top:3px">${escHtml(f.resumen)}</div></div>
        <div style="display:flex;gap:6px;align-items:center">${chip(f.estadoEs)}<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-f="${escHtml(f.feedId)}" onclick="falaVerFeed(this.dataset.f,this)">Ver detalle</button></div>
        <div class="fala-det" style="width:100%"></div>
      </div>`).join(''):'<div style="font-size:13px;color:var(--gray)">No hay envíos en los últimos 30 días.</div>')}`;
}
async function falaVerFeed(feedId,btn){
  const det=btn.closest('div[style]').parentElement.querySelector('.fala-det'); det.innerHTML='<span style="font-size:12px;color:var(--gray)">Consultando…</span>';
  const r=await falaLlamar('FeedStatus',{feedId});
  if(!r.ok){ det.innerHTML='<span style="font-size:12px;color:#c53030">'+escHtml(r.mensaje||'')+'</span>'; return; }
  const f=r.feed;
  det.innerHTML=`<div style="font-size:12.5px;margin-top:8px;background:#faf8f6;border-radius:8px;padding:8px 10px">${escHtml(f.resumen)}<br><span style="color:var(--gray)">Procesados ${f.procesados}/${f.total} · con error ${f.fallidos}</span>
    ${f.errores.length?'<div style="color:#c53030;margin-top:6px">'+f.errores.map(e=>'• '+(e.sku?escHtml(e.sku)+': ':'')+escHtml(e.mensaje)).join('<br>')+'</div>':''}</div>`;
}
async function falaRevisarProducto(id){
  let x=null; try{ const d=await fdb.collection('falabella').doc(id).get(); x=d.exists?d.data():null; }catch(e){}
  if(!x||!x.feedId){ showToast('Ese producto no tiene envío registrado','error'); return; }
  showToast('Consultando a Falabella…','success');
  const r=await falaLlamar('FeedStatus',{feedId:x.feedId});
  if(!r.ok){ showToast(r.mensaje||'No se pudo consultar','error'); return; }
  const f=r.feed; let estado, errores=f.errores.map(e=>e.mensaje);
  if(f.estado==='Finished'&&!f.fallidos) estado='Publicado ✅';
  else if(f.estado==='Finished'||f.estado==='Error') estado='Con errores';
  else if(f.estado==='Canceled') estado='Cancelado';
  else estado='Procesando ⏳';
  let resumen=f.resumen;
  if(x.feedFotos&&estado==='Publicado ✅'){
    const rf=await falaLlamar('FeedStatus',{feedId:x.feedFotos});
    if(rf.ok&&rf.feed.fallidos){ estado='Con errores'; errores=errores.concat(rf.feed.errores.map(e=>'Fotos: '+e.mensaje)); resumen='El producto se cargó, pero las fotos tuvieron errores.'; }
    else if(rf.ok&&rf.feed.estado!=='Finished') resumen+=' Las fotos aún se están procesando.';
  }
  try{ await fdb.collection('falabella').doc(id).set({estado,errores,resumen,revisado:new Date().toISOString()},{merge:true}); }catch(e){}
  cargarFalabellaEstado();
}
async function falaReenviarFotos(id){
  let x=null; try{ const d=await fdb.collection('falabella').doc(id).get(); x=d.exists?d.data():null; }catch(e){}
  if(!x||!x.sku||!(x.fotos||[]).length){ showToast('No hay fotos guardadas para ese producto','error'); return; }
  showToast('Preparando las fotos (JPG 1000x1000)…','success');
  const r=await falaSubirFotos(x.sku,x.fotos,null);
  if(!r.ok){ showToast(r.mensaje||'No se pudieron enviar','error'); return; }
  try{ await fdb.collection('falabella').doc(id).set({feedFotos:r.feedId,fotosPendientes:false,fotosFalabella:r.preparadas},{merge:true}); }catch(e){}
  showToast(r.fotos+' foto(s) enviadas ✓'+(r.fallos.length?' (no se pudo preparar la '+r.fallos.join(', ')+')':''),'success'); cargarFalabellaEstado();
}

// ══ SUBIR A VTEX (botón V) ══
// Pasa por el Apps Script de VTEX (ahí viven las llaves). Crea producto + fotos + precio + stock en un paso.
let _vtexProd=null, _vtexDatos=null, _vtexVars=[];
const vtexN=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
async function abrirVtex(id){
  const p=products.find(x=>x.id===id); if(!p) return;
  _vtexProd=p;
  _vtexVars=(p.tamanos&&p.tamanos.length)?p.tamanos:[];
  let ov=g('vtex-modal'); if(ov) ov.remove();
  ov=document.createElement('div'); ov.id='vtex-modal';
  ov.style.cssText='position:fixed;inset:0;background:rgba(26,26,26,.45);backdrop-filter:blur(4px);z-index:820;display:flex;align-items:center;justify-content:center;padding:14px';
  ov.innerHTML=`<div style="background:#fff;border-radius:20px;width:100%;max-width:680px;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)">
    <div style="padding:18px 22px 12px;border-bottom:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:17px"><span style="background:#f71963;color:#fff;border-radius:6px;padding:1px 7px;margin-right:6px">V</span>Subir a VTEX</b><button onclick="g('vtex-modal').remove()" style="border:none;background:#f3efed;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:18px">×</button></div>
      <div id="vx-badge" style="margin-top:8px;min-height:22px;font-size:12px;color:var(--gray)">Conectando con VTEX…</div>
    </div>
    <div id="vx-cuerpo" style="overflow-y:auto;padding:4px 22px 16px;flex:1">
      ${_vtexVars.length?`<label style="${falaLbl}">Tamaño (cada tamaño se sube como un producto aparte)</label><select id="vx-var" onchange="vtexAplicarVariante()" style="${falaInput}">${_vtexVars.map((t,i)=>`<option value="${i}">${escHtml(t.t)} · ${addiPesos(t.p)}</option>`).join('')}</select>`:''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div><label style="${falaLbl}">Código de referencia</label><input id="vx-ref" style="${falaInput}"></div>
        <div><label style="${falaLbl}">EAN <span style="font-weight:400;color:var(--gray)">(solo números · si no tiene, va uno interno)</span></label><input id="vx-ean" inputmode="numeric" maxlength="13" style="${falaInput}"></div>
      </div>
      <label style="${falaLbl}">Nombre del producto</label><input id="vx-nombre" maxlength="150" style="${falaInput}">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 12px">
        <div><label style="${falaLbl}">Precio (COP)</label><input id="vx-precio" type="number" min="0" style="${falaInput}"></div>
        <div><label style="${falaLbl}">Precio antes <span style="font-weight:400;color:var(--gray)">(opcional)</span></label><input id="vx-antes" type="number" min="0" style="${falaInput}"></div>
        <div><label style="${falaLbl}">Stock</label><input id="vx-stock" type="number" min="0" style="${falaInput}"></div>
      </div>
      <label style="${falaLbl}">Marca (de las que ya tienes en VTEX)</label>
      <select id="vx-marca" style="${falaInput}"><option value="">Cargando marcas…</option></select>
      <div id="vx-marca-aviso" style="font-size:11.5px;color:#8a6d00;margin-top:4px"></div>
      <label style="${falaLbl}">Categoría de VTEX</label>
      <div id="vx-cat-sel" style="font-size:12.5px;margin-bottom:6px;color:var(--gray)">Ninguna elegida</div>
      <input id="vx-cat-buscar" placeholder="🔍 Busca: anticaída, shampoo, labios…" oninput="vtexFiltrarCats()" autocomplete="off" style="${falaInput}">
      <div id="vx-cats" style="max-height:170px;overflow-y:auto;margin-top:6px;border:1px solid var(--border);border-radius:10px;display:none"></div>
      <div style="${falaLbl}">Paquete (medidas en cm, peso en kg)</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        <input id="vx-alto" type="number" min="1" placeholder="Alto" title="Alto (cm)" style="${falaInput}">
        <input id="vx-ancho" type="number" min="1" placeholder="Ancho" title="Ancho (cm)" style="${falaInput}">
        <input id="vx-largo" type="number" min="1" placeholder="Largo" title="Largo (cm)" style="${falaInput}">
        <input id="vx-peso" type="number" min="0" step="0.01" placeholder="Peso" title="Peso (kg)" style="${falaInput}">
      </div>
      <label style="${falaLbl}">Fotos (un link https por línea, máximo 8)</label>
      <textarea id="vx-fotos" rows="3" oninput="vtexVerFotos()" style="${falaInput};resize:vertical"></textarea>
      <div id="vx-fotos-ver" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:10px">
        <label style="${falaLbl};margin:0">Descripción</label>
        <button type="button" id="vx-ia" onclick="vtexIA()" class="a-btn-outline" style="font-size:12px;padding:7px 12px;white-space:nowrap">✨ Descripción y atributos con IA</button>
      </div>
      <textarea id="vx-desc" rows="8" style="${falaInput};resize:vertical;margin-top:6px"></textarea>
      <details style="margin-top:12px"><summary style="cursor:pointer;font-size:12.5px;color:var(--primary)">Atributos (opcional) — modo de uso, componentes, INVIMA…</summary>
        <label style="${falaLbl}">Modo de uso</label><textarea id="vx-modo" rows="2" style="${falaInput};resize:vertical"></textarea>
        <label style="${falaLbl}">Componentes</label><textarea id="vx-comp" rows="2" style="${falaInput};resize:vertical"></textarea>
        <label style="${falaLbl}">Contraindicaciones</label><textarea id="vx-contra" rows="2" style="${falaInput};resize:vertical"></textarea>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
          <div><label style="${falaLbl}">Presentación</label><input id="vx-pres" style="${falaInput}"></div>
          <div><label style="${falaLbl}">Registro INVIMA</label><input id="vx-invima" style="${falaInput}"></div>
        </div>
      </details>
    </div>
    <div id="vx-pie" style="padding:14px 22px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px">
      <button class="a-btn-outline" onclick="g('vtex-modal').remove()">Cancelar</button>
      <button class="a-btn" onclick="vtexRevisar()" style="background:#1a1a1a">Revisar y subir →</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  g('vx-fotos').value=((p.imgs&&p.imgs.length)?p.imgs:(p.img?[p.img]:[])).filter(u=>/^https:\/\//i.test(u)).slice(0,8).join('\n');
  g('vx-desc').value=_txtPlano(p.desc);
  const tv=(p.textos&&p.textos.vtex)||{};
  [['vx-desc','descripcion'],['vx-modo','modoUso'],['vx-comp','componentes'],['vx-contra','contraindicaciones'],['vx-pres','presentacion'],['vx-invima','invima']].forEach(([el,k])=>{ if(tv[k]) g(el).value=tv[k]; });
  g('vx-stock').value=typeof p.cantidad==='number'?Math.max(0,p.cantidad):0;
  vtexAplicarVariante(); vtexVerFotos();
  if(!_vtexDatos){
    const r=await addiLlamar('vtex_datos');
    if(!g('vtex-modal')) return;
    if(!r.ok){ g('vx-badge').innerHTML='<span style="color:#b42318">⚠️ '+escHtml(r.mensaje||'No pude conectar con VTEX.')+(r.sinUrl?' Conéctalo en la pestaña "Pedidos Addi".':'')+'</span>'; return; }
    _vtexDatos=r;
  }
  vtexPintarMarcas(); vtexSugerirCat(); vtexPintarBadge();
}
// VTEX pide EAN de solo números (hasta 13). Si el producto no tiene código de barras, se arma uno interno
// de 13 dígitos que empieza por 2 (rango que GS1 reserva para uso interno), con dígito de control válido.
function vtexEanInterno(p,variante){
  const id=String(p.id).replace(/\D/g,'').slice(-9).padStart(9,'0');
  const base='2'+id+String(variante||0).padStart(2,'0');
  const suma=base.split('').reduce((a,d,i)=>a+Number(d)*(i%2?3:1),0);
  return base+((10-suma%10)%10);
}
function vtexRefActual(){
  const p=_vtexProd, base=String(p.sku||'').trim()||('ART-'+p.id);
  const t=_vtexVars.length?_vtexVars[Number((g('vx-var')||{}).value)||0]:null;
  return {ref:base+(t?'-'+_slugRef(t.t):''), t};
}
function vtexPintarBadge(){
  if(!_vtexDatos||!g('vx-badge')) return;
  const ya=((_vtexProd.vtex)||{})[vtexRefActual().ref];
  g('vx-badge').innerHTML=`<span style="background:#fde7ef;color:#b0124a;font-weight:700;padding:3px 10px;border-radius:20px">VTEX · ${escHtml(_vtexDatos.cuenta||'')}</span>`
    +(ya?` <span style="font-size:11.5px;color:#276749;margin-left:6px">✓ Ya se subió el ${escHtml(new Date(ya.fecha).toLocaleDateString('es-CO'))}. Si lo subes otra vez, solo se actualizan precio y stock.</span>`:'');
}
function vtexAplicarVariante(){
  const p=_vtexProd, {ref,t}=vtexRefActual(), ya=((p.vtex)||{})[ref]||{};
  const m=estimarMedidas(p,t?t.t:'');
  g('vx-ref').value=ref;
  const eanTienda=String(p.ean||p.codigoBarras||'').replace(/\s/g,'');
  g('vx-ean').value=ya.ean||(/^\d{8,13}$/.test(ref)?ref:(!t&&/^\d{8,13}$/.test(eanTienda)?eanTienda:vtexEanInterno(p,t?_vtexVars.indexOf(t)+1:0)));
  g('vx-nombre').value=p.name+(t?' - '+t.t:'');
  g('vx-precio').value=t?t.p:(Number(p.price)||'');
  g('vx-antes').value=t?'':(Number(p.oldPrice)||'');
  g('vx-alto').value=ya.alto||m.alto; g('vx-ancho').value=ya.ancho||m.ancho; g('vx-largo').value=ya.largo||m.largo; g('vx-peso').value=ya.peso||PESO_VTEX_KG;
  if(_vtexDatos){ vtexPintarMarcas(); vtexSugerirCat(); vtexPintarBadge(); }
}
function vtexVerFotos(){
  const urls=String(g('vx-fotos').value||'').split(/\s+/).filter(Boolean);
  g('vx-fotos-ver').innerHTML=urls.slice(0,8).map(u=>/^https:\/\//i.test(u)
    ?`<img src="${escHtml(u)}" style="width:54px;height:54px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" onerror="this.style.outline='2px solid #e53e3e'">`
    :`<span style="font-size:11px;color:#b42318">⚠️ no es https</span>`).join('')+(urls.length>8?'<span style="font-size:11px;color:#b42318">Solo se envían 8</span>':'');
}
function vtexPintarMarcas(){
  const sel=g('vx-marca'); if(!sel) return;
  const marcas=_vtexDatos.marcas||[], p=_vtexProd;
  const previa=(((p.vtex)||{})[vtexRefActual().ref]||{}).marca||p.brand||'';
  const exacta=marcas.find(m=>vtexN(m)===vtexN(previa));
  sel.innerHTML='<option value="">— Elige la marca —</option>'+marcas.map(m=>`<option ${m===exacta?'selected':''}>${escHtml(m)}</option>`).join('');
  g('vx-marca-aviso').innerHTML=(previa&&!exacta?'La marca "'+escHtml(previa)+'" no está creada en tu VTEX. Elige una de la lista, o créala primero en VTEX (Catálogo → Marcas) y toca ':'¿No ves una marca o categoría nueva? Toca ')
    +'<a href="#" onclick="vtexRefrescar();return false" style="color:var(--primary)">🔄 Actualizar lista</a>';
}
async function vtexRefrescar(){
  g('vx-marca-aviso').textContent='Actualizando desde VTEX…';
  const r=await addiLlamar('vtex_datos',{refrescar:true});
  if(!g('vtex-modal')) return;
  if(!r.ok){ g('vx-marca-aviso').textContent=r.mensaje||'No se pudo actualizar'; return; }
  const cat=g('vx-cat-sel').dataset.id;
  _vtexDatos=r; vtexPintarMarcas(); if(!cat) vtexSugerirCat();
  showToast('Lista de VTEX actualizada ✓','success');
}
function vtexSugerirCat(){
  const p=_vtexProd, cats=_vtexDatos.categorias||[];
  const sug=(((p.vtex)||{})[vtexRefActual().ref]||{}).categoria||categoriaVtexLocal(p);
  g('vx-cat-sel').textContent='Ninguna elegida'; delete g('vx-cat-sel').dataset.id;
  if(!sug){ g('vx-cat-buscar').value=String(p.subcat||p.cat||'').split(/\s+/)[0]||''; vtexFiltrarCats(); return; }
  const s=vtexN(sug); let hall=cats.filter(c=>vtexN(c.ruta)===s);
  if(!hall.length) hall=cats.filter(c=>vtexN(c.ruta).endsWith(' > '+s));
  if(hall.length>1) hall=hall.filter(c=>c.hoja);
  if(hall.length===1) vtexElegirCat(hall[0].id,hall[0].ruta);
  else { g('vx-cat-buscar').value=sug.split('>').pop().trim(); vtexFiltrarCats(); }
}
function vtexFiltrarCats(){
  const box=g('vx-cats'); if(!_vtexDatos) return;
  const pal=vtexN(g('vx-cat-buscar').value).split(/\s+/).filter(w=>w.length>1);
  if(!pal.length){ box.style.display='none'; return; }
  // Se pueden elegir también las categorías que tienen subcategorías (ej. mktaddi > Belleza y salud > Electrodomésticos de Belleza)
  const res=_vtexDatos.categorias.filter(c=>pal.every(w=>vtexN(c.ruta).includes(w))).sort((a,b)=>a.ruta.split('>').length-b.ruta.split('>').length).slice(0,60);
  box.style.display='block';
  box.innerHTML=res.length?res.map(c=>`<div data-id="${escHtml(c.id)}" data-r="${escHtml(c.ruta)}" onclick="vtexElegirCat(this.dataset.id,this.dataset.r)" style="padding:8px 11px;font-size:12.5px;cursor:pointer;border-bottom:1px solid #f3efed" onmouseover="this.style.background='#fdf2f6'" onmouseout="this.style.background=''">${escHtml(c.ruta)}${c.hoja?'':' <span style="font-size:11px;color:var(--gray)">(categoría general)</span>'}</div>`).join('')
    :'<div style="padding:10px;font-size:12.5px;color:var(--gray)">Sin resultados. Prueba con otra palabra.</div>';
}
function vtexElegirCat(id,ruta){
  const s=g('vx-cat-sel'); s.innerHTML=`<b style="color:#1a1a1a">✓ ${escHtml(ruta)}</b>`; s.dataset.id=id; s.dataset.ruta=ruta;
  g('vx-cats').style.display='none'; g('vx-cat-buscar').value='';
}
async function vtexIA(){
  const b=g('vx-ia'), p=_vtexProd; if(!p) return;
  b.disabled=true; b.textContent='✨ Escribiendo…';
  try{
    const {mapa}=await atributosConIA([p]);
    const at=mapa[String(p.id)];
    if(!g('vtex-modal')) return;
    if(!at){ showToast('La IA no respondió. Intenta de nuevo.','error'); }
    else{
      if(at.descripcion) g('vx-desc').value=at.descripcion;
      const poner=(id,v)=>{ if(v) g(id).value=v; };
      poner('vx-modo',at.modoUso); poner('vx-comp',at.componentes); poner('vx-contra',at.contraindicaciones); poner('vx-invima',at.invima);
      const t=vtexRefActual().t; poner('vx-pres',t?((at.presentacion?at.presentacion+' · ':'')+'Tamaño: '+t.t):at.presentacion);
      if(at.categoria&&!g('vx-cat-sel').dataset.id){
        const s=vtexN(at.categoria), c=_vtexDatos&&_vtexDatos.categorias.filter(x=>x.hoja&&vtexN(x.ruta).endsWith(s));
        if(c&&c.length===1) vtexElegirCat(c[0].id,c[0].ruta);
      }
      showToast('Listo ✓ Revisa la descripción y los atributos','success');
    }
  }catch(e){ showToast('Sin conexión con la IA','error'); }
  if(g('vx-ia')){ b.disabled=false; b.textContent='✨ Descripción y atributos con IA'; }
}
function vtexDatosForm(){
  const v=id=>String((g(id)||{}).value||'').trim();
  return { ref:v('vx-ref'), ean:v('vx-ean'), nombre:v('vx-nombre'), marca:v('vx-marca'),
    categoria:g('vx-cat-sel').dataset.ruta||'', categoriaId:g('vx-cat-sel').dataset.id||'',
    precio:Number(v('vx-precio')), precioAntes:Number(v('vx-antes'))||'', stock:v('vx-stock')===''?'':Number(v('vx-stock')),
    alto:Number(v('vx-alto')), ancho:Number(v('vx-ancho')), largo:Number(v('vx-largo')), peso:Number(v('vx-peso')),
    imagenes:v('vx-fotos').split(/\s+/).filter(u=>/^https:\/\//i.test(u)).slice(0,8),
    descripcion:v('vx-desc'), modoUso:v('vx-modo'), componentes:v('vx-comp'), contraind:v('vx-contra'), presentacion:v('vx-pres'), invima:v('vx-invima') };
}
function vtexRevisar(){
  if(!_vtexDatos){ showToast('Aún no hay conexión con VTEX','error'); return; }
  const d=vtexDatosForm(), f=[];
  if(!/^[A-Za-z0-9._-]{2,60}$/.test(d.ref)) f.push('código de referencia (solo letras, números, punto o guion)');
  if(!/^\d{8,13}$/.test(d.ean)) f.push('EAN (VTEX lo pide: de 8 a 13 números)');
  if(d.nombre.length<3) f.push('nombre');
  if(!(d.precio>0)) f.push('precio');
  if(d.precioAntes&&d.precioAntes<=d.precio) f.push('precio antes (debe ser mayor que el precio, o vacío)');
  if(d.stock===''||!(d.stock>=0)) f.push('stock');
  if(!d.marca) f.push('marca');
  if(!d.categoriaId) f.push('categoría');
  ['alto','ancho','largo'].forEach(k=>{ if(!(d[k]>0)) f.push(k); });
  if(!(d.peso>0)) f.push('peso');
  if(!d.imagenes.length) f.push('al menos 1 foto https');
  if(d.descripcion.length<20) f.push('descripción');
  if(f.length){ showToast('Falta: '+f.join(', '),'error'); return; }
  const fila=(k,v)=>`<tr><td style="padding:5px 8px;color:var(--gray);font-size:12px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:5px 8px;font-size:12.5px">${v}</td></tr>`;
  const ya=((_vtexProd.vtex)||{})[d.ref];
  g('vx-cuerpo').style.display='none';
  let rs=g('vx-resumen'); if(!rs){ rs=document.createElement('div'); rs.id='vx-resumen'; rs.style.cssText='overflow-y:auto;padding:14px 22px;flex:1'; g('vx-cuerpo').after(rs); }
  rs.style.display='block';
  const attrs=[['Modo de uso',d.modoUso],['Componentes',d.componentes],['Contraindicaciones',d.contraind],['Presentación',d.presentacion],['INVIMA',d.invima]].filter(a=>a[1]);
  rs.innerHTML=`<div style="font-weight:700;margin-bottom:8px">Revisa antes de subir</div>
    <div style="background:${ya?'#eafbf0;color:#276749':'#fde7ef;color:#b0124a'};border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">${ya?'Este código ya está en VTEX: solo se actualizarán el precio y el stock.':'Se creará en VTEX <b>activo y a la venta</b> (VTEX / Addi). Las fotos tardan unos segundos en subir.'}</div>
    <table style="width:100%;border-collapse:collapse">
      ${fila('Referencia',escHtml(d.ref))}${fila('EAN',escHtml(d.ean)+(d.ean===vtexEanInterno(_vtexProd,vtexRefActual().t?_vtexVars.indexOf(vtexRefActual().t)+1:0)?' <span style="color:var(--gray)">(código interno)</span>':''))}${fila('Nombre',escHtml(d.nombre))}${fila('Marca',escHtml(d.marca))}${fila('Categoría',escHtml(d.categoria))}
      ${fila('Precio',addiPesos(d.precio)+(d.precioAntes?' <span style="text-decoration:line-through;color:var(--gray)">'+addiPesos(d.precioAntes)+'</span>':''))}${fila('Stock',d.stock)}
      ${fila('Paquete',d.alto+' × '+d.ancho+' × '+d.largo+' cm · '+d.peso+' kg')}
      ${fila('Atributos',attrs.length?attrs.map(a=>a[0]+': <b>'+escHtml(String(a[1]).slice(0,120))+'</b>').join('<br>'):'—')}
      ${fila('Fotos',d.imagenes.map(u=>`<img src="${escHtml(u)}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;margin:0 4px 4px 0">`).join(''))}
    </table>
    <div style="font-size:12px;color:var(--gray);margin:12px 0 4px">Descripción</div>
    <div style="font-size:12.5px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;max-height:180px;overflow-y:auto;white-space:pre-wrap">${escHtml(d.descripcion)}</div>`;
  g('vx-pie').innerHTML=`<button class="a-btn-outline" onclick="vtexVolver()">← Corregir</button>
    <button class="a-btn" id="vx-enviar" onclick="vtexEnviar()" style="background:#f71963">✅ Confirmar y subir</button>`;
}
function vtexVolver(){
  g('vx-resumen').style.display='none'; g('vx-cuerpo').style.display='';
  g('vx-pie').innerHTML=`<button class="a-btn-outline" onclick="g('vtex-modal').remove()">Cancelar</button><button class="a-btn" onclick="vtexRevisar()" style="background:#1a1a1a">Revisar y subir →</button>`;
}
async function vtexEnviar(){
  const p=_vtexProd, d=vtexDatosForm(), b=g('vx-enviar');
  b.disabled=true; b.textContent='Subiendo… (puede tardar hasta 1 minuto)';
  const r=await addiLlamar('vtex_crear',{producto:d});
  if(!g('vtex-modal')) return;
  if(!r.ok){
    b.disabled=false; b.textContent='✅ Confirmar y subir';
    const msg=r.mensaje||'VTEX no aceptó el producto.';
    g('vx-resumen').insertAdjacentHTML('afterbegin',`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">❌ ${escHtml(msg)}<div style="margin-top:6px"><button class="a-btn-outline" style="font-size:11.5px;padding:4px 10px" data-t="${escHtml(msg)}" onclick="navigator.clipboard.writeText(this.dataset.t).then(()=>showToast('Error copiado','success'))">📋 Copiar el error</button></div></div>`);
    g('vx-resumen').scrollTop=0;
    return;
  }
  // Se guarda en el producto (para saber que ya se subió y llenar la próxima vez)
  const info={productId:String(r.productId||''),skuId:String(r.skuId||''),marca:d.marca,categoria:d.categoria,ean:d.ean,alto:d.alto,ancho:d.ancho,largo:d.largo,peso:d.peso,fecha:new Date().toISOString()};
  p.vtex=Object.assign({},p.vtex||{},{[d.ref]:info});
  try{ await fdb.collection('productos').doc(String(p.id)).set({vtex:{[d.ref]:info}},{merge:true}); limpiarCacheProductos(); }catch(e){ console.warn('vtex guardar',e); }
  const avisos=r.mensaje&&r.mensaje!=='OK'?r.mensaje:'';
  g('vx-resumen').innerHTML=`<div style="text-align:center;padding:18px 6px">
    <div style="font-size:40px">✅</div>
    <div style="font-weight:800;font-size:16px;margin:6px 0">${escHtml(r.estado||'Listo')} en VTEX</div>
    <div style="font-size:12.5px;color:var(--gray)">Producto #${escHtml(info.productId)} · SKU #${escHtml(info.skuId)}</div>
    ${avisos?`<div style="background:#fff8e1;color:#8a6d00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-top:12px;text-align:left">⚠️ ${escHtml(avisos)}</div>`:''}
    <div style="font-size:12px;color:var(--gray);margin-top:12px">Addi lo toma de VTEX por su cuenta; puede tardar un rato en aparecer allá.</div></div>`;
  g('vx-pie').innerHTML=`<button class="a-btn" onclick="g('vtex-modal').remove()" style="background:#1a1a1a">Cerrar</button>`;
  renderAdminTable();
}

// ══ VTEX - PRECIOS Y STOCK: ver y cambiar precio y stock de todos tus productos en VTEX ══
let _vpItems=[], _vpCambios={}, _vpResultados={};
async function cargarVtexPrecios(){
  const box=g('vp-lista'); if(!box) return;
  if(Object.keys(_vpCambios).length&&!confirm('Tienes cambios sin guardar. ¿Descartarlos y recargar?')) return;
  _vpCambios={}; _vpResultados={}; vtexPreciosBoton();
  box.innerHTML='<div style="color:var(--gray);font-size:13px">Trayendo tus productos de VTEX con precio y stock (puede tardar unos segundos)…</div>';
  g('vp-resumen').textContent='';
  const r=await addiLlamar('vtex_precios');
  if(!r.ok){ box.innerHTML=`<div style="color:#c53030;font-size:13px">${escHtml(r.mensaje||'No se pudo conectar con VTEX')}${r.sinUrl?' Conéctalo en la pestaña "Pedidos Addi".':''}</div>`; return; }
  _vpItems=(r.items||[]).sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre)));
  pintarVtexPrecios();
}
function vpValor(it,campo){ const c=_vpCambios[it.skuId]; return c&&c[campo]!==undefined?c[campo]:it[campo]; }
function pintarVtexPrecios(){
  const box=g('vp-lista'); if(!box) return;
  const q=String(g('vp-buscar').value||'').toLowerCase().trim(), f=g('vp-filtro').value;
  const lista=_vpItems.filter(it=>{
    const st=Number(vpValor(it,'stock'));
    if(q&&!(it.nombre+' '+it.variante+' '+it.ref+' '+it.skuId).toLowerCase().includes(q)) return false;
    if(f==='sin') return it.stock!==null&&st<=0;
    if(f==='bajo') return st>=1&&st<=3;
    if(f==='sinprecio') return !(Number(it.precio)>0);
    if(f==='cambios') return !!_vpCambios[it.skuId];
    return true;
  });
  const sinStock=_vpItems.filter(it=>it.stock!==null&&Number(it.stock)<=0).length;
  g('vp-resumen').innerHTML=`${_vpItems.length} producto(s) en VTEX · <b style="color:#c53030">${sinStock} sin stock</b>${lista.length!==_vpItems.length?' · mostrando '+lista.length:''}`;
  const inp='width:100%;padding:7px 8px;border:1px solid var(--border);border-radius:8px;font-size:13px;box-sizing:border-box';
  box.innerHTML=lista.length?lista.slice(0,300).map(it=>{
    const c=_vpCambios[it.skuId]||{}, res=_vpResultados[it.skuId];
    const marca=k=>c[k]!==undefined?';border-color:#f71963;background:#fff5f8':'';
    const st=Number(vpValor(it,'stock'));
    return `<div style="border:1px solid ${c&&Object.keys(c).length?'#f7b3c9':'var(--border)'};border-radius:12px;padding:10px 12px;margin-bottom:8px;background:#fff;display:flex;flex-wrap:wrap;gap:10px;align-items:center" class="vp-fila">
      ${it.imagen?`<img src="${escHtml(it.imagen)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" loading="lazy" onerror="this.style.visibility='hidden'">`:'<div style="width:52px;height:52px;border-radius:8px;background:#f3efed"></div>'}
      <div style="min-width:160px;flex:1"><b style="font-size:13px">${escHtml(it.nombre)}</b>${it.variante?` <span style="font-size:12px;color:var(--gray)">· ${escHtml(it.variante)}</span>`:''}
        <div style="font-size:11px;color:var(--gray)">Ref ${escHtml(it.ref||'—')} · SKU ${escHtml(it.skuId)}${it.activo?'':' · <b>inactivo</b>'}${it.reservado?' · '+it.reservado+' reservado(s)':''}</div>
        ${it.stock!==null&&st<=0?'<span style="font-size:10.5px;font-weight:700;color:#c53030">🔴 Sin stock</span>':st>=1&&st<=3?'<span style="font-size:10.5px;font-weight:700;color:#b7791f">🟠 Stock bajo</span>':''}
        ${res?`<div style="font-size:11.5px;margin-top:3px;color:${res.ok?'#276749':'#c53030'}">${res.ok?'✓ Guardado':'❌ '+escHtml(res.mensaje)}</div>`:''}
        ${it.errorPrecio?`<div style="font-size:11px;color:#c53030">Precio: ${escHtml(it.errorPrecio)}</div>`:''}</div>
      <div style="display:flex;gap:8px;flex:0 1 330px;min-width:250px">
      <label style="font-size:10.5px;color:var(--gray);flex:1.2">Precio<input type="number" min="0" value="${vpValor(it,'precio')??''}" data-sku="${escHtml(it.skuId)}" data-k="precio" oninput="vpCambio(this)" style="${inp}${marca('precio')}"></label>
      <label style="font-size:10.5px;color:var(--gray);flex:1.2">Precio antes<input type="number" min="0" value="${vpValor(it,'precioAntes')&&vpValor(it,'precioAntes')!==vpValor(it,'precio')?vpValor(it,'precioAntes'):''}" placeholder="—" data-sku="${escHtml(it.skuId)}" data-k="precioAntes" oninput="vpCambio(this)" style="${inp}${marca('precioAntes')}"></label>
      <label style="font-size:10.5px;color:var(--gray);flex:.8">Stock<input type="number" min="0" step="1" value="${vpValor(it,'stock')??''}" data-sku="${escHtml(it.skuId)}" data-k="stock" oninput="vpCambio(this)" style="${inp}${marca('stock')}"></label>
      </div>
    </div>`;}).join('')+(lista.length>300?'<div style="font-size:12px;color:var(--gray)">Mostrando 300. Usa el buscador para ver los demás.</div>':'')
    :'<div style="color:var(--gray);font-size:13px;padding:10px 0">Nada con ese filtro.</div>';
}
function vpCambio(el){
  const sku=el.dataset.sku, k=el.dataset.k, it=_vpItems.find(x=>x.skuId===sku); if(!it) return;
  const v=el.value===''?'':Number(el.value);
  const original=k==='precioAntes'?(it.precioAntes&&it.precioAntes!==it.precio?it.precioAntes:''):it[k];
  const c=_vpCambios[sku]||{};
  if(String(v)===String(original??'')) delete c[k]; else c[k]=v;
  if(Object.keys(c).length) _vpCambios[sku]=c; else delete _vpCambios[sku];
  delete _vpResultados[sku];
  el.style.borderColor=c[k]!==undefined?'#f71963':''; el.style.background=c[k]!==undefined?'#fff5f8':'';
  vtexPreciosBoton();
}
function vtexPreciosBoton(){
  const n=Object.keys(_vpCambios).length, b=g('vp-guardar'); if(!b) return;
  b.disabled=!n; b.textContent=n?'💾 Guardar cambios ('+n+')':'💾 Guardar cambios';
}
async function guardarVtexPrecios(){
  const ids=Object.keys(_vpCambios); if(!ids.length) return;
  const cambios=[], malos=[];
  ids.forEach(sku=>{
    const it=_vpItems.find(x=>x.skuId===sku), c=_vpCambios[sku], d={skuId:sku};
    if(c.precio!==undefined||c.precioAntes!==undefined){
      const precio=Number(vpValor(it,'precio')), antes=Number(vpValor(it,'precioAntes'))||0;
      if(!(precio>0)) malos.push(it.nombre+': precio');
      else if(antes&&antes<=precio) malos.push(it.nombre+': el "precio antes" debe ser mayor que el precio');
      d.precio=precio; d.precioAntes=antes; d.costo=it.costo||precio;
    }
    if(c.stock!==undefined){ const st=Number(c.stock); if(c.stock===''||!(st>=0)||!Number.isInteger(st)) malos.push(it.nombre+': stock'); d.stock=st; }
    cambios.push(d);
  });
  if(malos.length){ showToast('Revisa: '+malos.slice(0,3).join(' · '),'error'); return; }
  const resumen=cambios.map(d=>{ const it=_vpItems.find(x=>x.skuId===d.skuId); return '• '+it.nombre+(d.precio!==undefined?' → $'+Math.round(d.precio).toLocaleString('es-CO'):'')+(d.stock!==undefined?' · stock '+d.stock:''); });
  if(!confirm('¿Actualizar en VTEX?\n\n'+resumen.slice(0,15).join('\n')+(resumen.length>15?'\n… y '+(resumen.length-15)+' más':''))) return;
  const b=g('vp-guardar'); b.disabled=true; b.textContent='Guardando en VTEX…';
  const r=await addiLlamar('vtex_precios_guardar',{cambios});
  if(!r.ok){ showToast(r.mensaje||'No se pudo guardar','error'); vtexPreciosBoton(); return; }
  (r.resultados||[]).forEach(x=>{
    _vpResultados[x.skuId]=x;
    if(x.ok){ const it=_vpItems.find(i=>i.skuId===x.skuId), c=_vpCambios[x.skuId]||{};
      if(it){ ['precio','stock'].forEach(k=>{ if(c[k]!==undefined) it[k]=c[k]; }); if(c.precio!==undefined||c.precioAntes!==undefined) it.precioAntes=Math.max(Number(it.precio)||0,Number(vpValor(it,'precioAntes'))||0); }
      delete _vpCambios[x.skuId]; }
  });
  vtexPreciosBoton(); pintarVtexPrecios();
  showToast(r.mal?`${r.bien} guardado(s), ${r.mal} con error (míralos en rojo)`:`${r.bien} producto(s) actualizados en VTEX ✓`, r.mal?'error':'success');
}

// ══ PEDIDOS ADDI (VTEX → Skydropx) ══
// Los pedidos y las guías pasan por el Apps Script de VTEX (allí viven las credenciales de VTEX y Skydropx).
let _addiUltAviso={}, _addiAvisos=[];
// Desde la "ventana de cancelación" VTEX ya confirmó la venta: esos son los pedidos para despachar
const addiCancelado=e=>/^(canceled|cancellation-requested|request-cancel|cancel)$/i.test(String(e||''));
const ADDI_CONFIRMADOS=['window-to-cancel','ready-for-handling','start-handling','handling','invoice','invoiced','on-order-completed'];
let _addiUrl=null, _addiPedidos=[], _addiGuias={}, _addiPed=null, _addiTarifas=[], _addiTarifaSel=null;
async function addiUrl(){
  if(_addiUrl!==null) return _addiUrl;
  try{ const d=await fdb.collection('config').doc('integraciones').get(); _addiUrl=(d.exists&&d.data().appsScriptUrl)||''; }catch(e){ _addiUrl=''; }
  return _addiUrl;
}
async function addiGuardarUrl(){
  const v=(g('addi-url').value||'').trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(v)){ showToast('Pega la URL de la app web de Apps Script (empieza por https://script.google.com/macros/s/ y termina en /exec)','error'); return; }
  try{ await fdb.collection('config').doc('integraciones').set({appsScriptUrl:v},{merge:true}); }catch(e){ showToast('No se pudo guardar la URL','error'); return; }
  _addiUrl=v; showToast('Conexión guardada ✓','success'); cargarPedidosAddi();
}
async function addiLlamar(accion,datos){
  const url=await addiUrl(); if(!url) return {ok:false,sinUrl:true,mensaje:'Falta conectar el Apps Script (pega su URL arriba).'};
  const u=window.firebase&&firebase.auth&&firebase.auth().currentUser; if(!u) return {ok:false,mensaje:'Inicia sesión en el panel con tu cuenta de administrador.'};
  let idToken=''; try{ idToken=await u.getIdToken(); }catch(e){ return {ok:false,mensaje:'Tu sesión expiró. Vuelve a entrar.'}; }
  try{
    // Sin encabezados personalizados: así Google acepta la llamada desde el navegador
    const r=await fetch(url,{method:'POST',body:JSON.stringify(Object.assign({accion,idToken},datos||{}))});
    return await r.json();
  }catch(e){ return {ok:false,mensaje:'El Apps Script no respondió. Revisa que esté implementado como "Aplicación web" con acceso "Cualquier persona".'}; }
}
const addiPesos=n=>'$'+Math.round(Number(n)||0).toLocaleString('es-CO');
function addiChip(txt){
  const c=/cancel/i.test(txt)&&!/confirmada/i.test(txt)?['#fff0f0','#c53030']:/factur|guía|confirmada/i.test(txt)?['#eafbf0','#276749']:/listo|prepar|aprobado/i.test(txt)?['#eef4ff','#2b4c9b']:['#fff8e1','#8a6d00'];
  return `<span style="font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:20px;background:${c[0]};color:${c[1]}">${escHtml(txt)}</span>`;
}
async function cargarPedidosAddi(){
  const box=g('addi-lista'); if(!box) return;
  const url=await addiUrl();
  g('addi-conexion').innerHTML=url
    ?`<details><summary style="cursor:pointer;font-size:12px;color:var(--gray)">⚙️ Conectado al Apps Script · cambiar</summary><div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input id="addi-url" value="${escHtml(url)}" style="flex:1;min-width:240px;padding:8px 11px;border:1px solid var(--border);border-radius:10px;font-size:12px"><button class="a-btn-outline" onclick="addiGuardarUrl()">Guardar</button><button class="a-btn-outline" onclick="addiProbar()">🔌 Probar Skydropx</button></div></details>`
    :`<div style="background:#fff8e1;border-radius:12px;padding:12px 14px;font-size:12.5px"><b>Conecta el Apps Script de VTEX</b> (Implementar → Aplicación web) y pega aquí su URL:<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><input id="addi-url" placeholder="https://script.google.com/macros/s/…/exec" style="flex:1;min-width:240px;padding:8px 11px;border:1px solid var(--border);border-radius:10px;font-size:12px"><button class="a-btn" onclick="addiGuardarUrl()" style="background:#1a1a1a">Guardar</button></div></div>`;
  if(!url){ box.innerHTML=''; return; }
  g('addi-conexion').insertAdjacentHTML('afterbegin',`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
    <span id="addi-saldo" style="background:#eafbf0;color:#276749;font-weight:700;font-size:12.5px;padding:6px 12px;border-radius:20px">💰 Saldo Skydropx: …</span>
    <button class="a-btn-outline" style="font-size:12px;padding:6px 12px" onclick="addiVerAvisos()">🔔 Avisos <span id="addi-navisos"></span></button></div>`);
  addiCargarSaldo(); addiCargarAvisos();
  box.innerHTML='<div style="color:var(--gray);font-size:13px;padding:10px 0">Trayendo los pedidos de VTEX…</div>';
  const [r,gs]=await Promise.all([addiLlamar('addi_pedidos',{dias:(n=>n<=3?n+1:n)(Number(g('addi-dias').value)||30)}), fdb.collection('guias').get().catch(()=>null)]);
  _addiGuias={}; if(gs) gs.forEach(d=>{ _addiGuias[d.id]=d.data(); });
  if(!r.ok){ box.innerHTML=`<div style="color:#c53030;font-size:13px">${escHtml(r.mensaje||'No se pudieron traer los pedidos')}</div>`; return; }
  _addiPedidos=r.pedidos||[]; pintarPedidosAddi();
}
// ══ PEDIDOS POR FUERA DE VTEX: pegas el pedido (o una captura), la IA lo organiza y se crea la guía en Skydropx ══
let _addiFueraImg='';
function addiFueraAbrir(){
  _addiFueraImg='';
  addiModalSimple('📋 Pedido por fuera de VTEX',`
    <div style="font-size:12.5px;color:var(--gray);margin-bottom:8px">Pega lo que te llegó (de Addi, WhatsApp, correo…) o sube una captura. La IA separa los productos y los datos de envío.</div>
    <textarea id="af-texto" rows="9" placeholder="Ej: Pedido 12345 · Ana Gómez · 3001234567 · Calle 45 # 12-30 apto 301, Chapinero, Bogotá · 2 Minoxidil Kirkland $89.900…" style="width:100%;border:1px solid var(--border);border-radius:10px;padding:10px;font-size:13px;font-family:inherit;resize:vertical"></textarea>
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:12.5px;cursor:pointer"><input type="file" id="af-img" accept="image/*" onchange="addiFueraImagen(this)"> <span>📷 o sube una captura del pedido</span></label>
    <img id="af-prev" alt="" style="display:none;max-width:100%;max-height:180px;border-radius:10px;margin-top:8px;border:1px solid var(--border)">
    <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="a-btn" id="af-btn" onclick="addiFueraOrganizar()" style="background:#1a1a1a">✨ Organizar y crear guía</button></div>`,560);
}
// La captura se achica en el navegador (máx. 1600 px) para que suba rápido
function addiFueraImagen(inp){
  const f=inp.files&&inp.files[0]; if(!f) return;
  const fr=new FileReader(); fr.onload=()=>{ const im=new Image(); im.onload=()=>{ const k=Math.min(1,1600/Math.max(im.width,im.height)); const c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height); _addiFueraImg=c.toDataURL('image/jpeg',.85); const pv=g('af-prev'); if(pv){ pv.src=_addiFueraImg; pv.style.display='block'; } }; im.src=fr.result; };
  fr.readAsDataURL(f);
}
async function addiFueraOrganizar(){
  const texto=(g('af-texto').value||'').trim(); if(!texto&&!_addiFueraImg){ showToast('Pega el pedido o sube una captura','error'); return; }
  const b=g('af-btn'); b.disabled=true; b.textContent='Organizando…';
  let j=null; try{ const r=await fetchAdmin('/api/generar-descripcion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modo:'pedido',texto,imagen:_addiFueraImg})}); j=await r.json(); }catch(e){}
  b.disabled=false; b.textContent='✨ Organizar y crear guía';
  if(!j||!j.ok||!j.pedido){ showToast((j&&(j.error||j.mensaje))||'No se pudo organizar el pedido','error'); return; }
  const d=j.pedido, num=v=>Math.round(Number(String(v||0).replace(/[^\d]/g,''))||0);
  const items=(Array.isArray(d.productos)?d.productos:[]).filter(x=>x&&x.nombre).map(x=>({nombre:String(x.nombre),cantidad:Math.max(1,Number(x.cantidad)||1),precio:num(x.precio)}));
  const subtotal=items.reduce((s,i)=>s+i.precio*i.cantidad,0);
  const id='FUERA-'+((String(d.numero||'').replace(/[^\w-]/g,'').slice(0,24))||Date.now().toString(36).toUpperCase());
  const ped={id,manual:true,numero:String(d.numero||''),estado:'manual',estadoTexto:'📋 Pedido por fuera de VTEX',total:num(d.total)||subtotal,envioCobrado:num(d.envio),valorProductos:subtotal||num(d.total),
    items:items.length?items:[{nombre:'Productos de belleza',cantidad:1,precio:num(d.total)}],observacion:String(d.observacion||''),
    cliente:{nombre:String(d.cliente||''),telefono:String(d.telefono||'').replace(/\D/g,'').replace(/^57(?=3\d{9}$)/,''),email:String(d.email||''),documento:String(d.documento||'')},
    direccion:{receptor:String(d.cliente||''),calle:String(d.direccion||''),complemento:String(d.complemento||''),barrio:String(d.barrio||''),ciudad:String(d.ciudad||''),departamento:String(d.departamento||''),
      codigoPostal:String(d.codigoPostal||'').replace(/\D/g,''),original:'',ordenada:false,referencia:String(d.referencia||'')}};
  if(_addiGuias[id]&&_addiGuias[id].manual){ if(!confirm('Ya tienes guardado el pedido '+id+'. ¿Reemplazar sus datos con estos?')) return; }
  // Se guarda de una vez en la lista "Por fuera" (aunque todavía no tenga guía)
  const reg={manual:true,estadoFuera:'pendiente',fecha:(_addiGuias[id]&&_addiGuias[id].fecha)||new Date().toISOString(),pedido:ped,datos:addiFueraDatos(ped)};
  try{ await fdb.collection('guias').doc(id).set(reg,{merge:true}); }catch(e){ showToast('No se pudo guardar el pedido','error'); return; }
  _addiGuias[id]=Object.assign(_addiGuias[id]||{},reg);
  if(g('addi-modal2')) g('addi-modal2').remove();
  showToast('📋 Pedido guardado en "Por fuera"','success'); pintarFueraAddi();
  abrirCotizarAddi(id,ped);
}
function addiFueraDatos(p){ const d=p.direccion||{}, c=p.cliente||{};
  return {cliente:d.receptor||c.nombre||'',telefono:c.telefono||'',email:c.email||'',direccion:d.calle||'',complemento:d.complemento||'',barrio:d.barrio||'',ciudad:d.ciudad||'',departamento:d.departamento||'',referencia:d.referencia||'',
    total:p.total||0,productos:(p.items||[]).map(i=>({nombre:i.nombre,cantidad:i.cantidad,precio:i.precio})),numero:p.numero||'',observacion:p.observacion||''}; }
// ══ LISTA "POR FUERA": todos los pedidos que llegaron por fuera de VTEX, con su seguimiento ══
async function cargarFueraAddi(){
  const box=g('addi-vista-fuera'); if(!box) return;
  if(!Object.keys(_addiGuias).length){ box.innerHTML='<div style="color:var(--gray);font-size:13px">Cargando…</div>';
    try{ const gs=await fdb.collection('guias').get(); gs.forEach(d=>{ _addiGuias[d.id]=d.data(); }); }catch(e){ box.innerHTML='<div style="color:#c53030;font-size:13px">No se pudieron leer los pedidos (¿sesión de administrador?).</div>'; return; } }
  pintarFueraAddi();
}
function addiFueraEstado(gu){
  if(gu.estadoFuera==='anulado') return ['❌ Anulado','#fff0f0','#c53030'];
  if(gu.estadoFuera==='entregado') return ['✅ Entregado','#eafbf0','#276749'];
  if(gu.guia&&!gu.cancelada) return ['🚚 En camino'+(gu.estadoEnvio?' · '+gu.estadoEnvio:''),'#eef4ff','#2b4c9b'];
  return ['⏳ Sin guía'+(gu.cancelada?' (la guía se canceló)':''),'#fff8e1','#8a4b00'];
}
function pintarFueraAddi(){
  const box=g('addi-vista-fuera'); if(!box) return;
  const filtro=(g('af-filtro')||{}).value||'activos', q=((g('af-buscar')||{}).value||'').toLowerCase().trim();
  const todos=Object.entries(_addiGuias).filter(([id,gu])=>gu&&gu.manual).sort((a,b)=>String(b[1].fecha).localeCompare(String(a[1].fecha)));
  const cuenta={activos:0,entregados:0,anulados:0};
  todos.forEach(([,gu])=>{ if(gu.estadoFuera==='anulado') cuenta.anulados++; else if(gu.estadoFuera==='entregado') cuenta.entregados++; else cuenta.activos++; });
  const l=todos.filter(([id,gu])=>(filtro==='todos'||(filtro==='activos'&&!/anulado|entregado/.test(gu.estadoFuera||''))||(filtro==='entregados'&&gu.estadoFuera==='entregado')||(filtro==='anulados'&&gu.estadoFuera==='anulado'))
    &&(!q||(id+' '+JSON.stringify(gu.datos||{})).toLowerCase().includes(q)));
  const btn=(t,f,extra)=>`<button class="a-btn-outline" onclick="${f}" style="font-size:12px;padding:6px 10px${extra||''}">${t}</button>`;
  const ae=id=>escHtml(JSON.stringify(id));
  box.innerHTML=`<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <input id="af-buscar" value="${escHtml(q)}" placeholder="🔍 Cliente, ciudad, producto o número" oninput="pintarFueraAddi()" style="flex:1;min-width:200px;padding:9px 12px;border:1px solid var(--border);border-radius:30px;font-size:13px">
      <select id="af-filtro" onchange="pintarFueraAddi()" style="padding:9px;border:1px solid var(--border);border-radius:10px;font-size:13px">
        <option value="activos"${filtro==='activos'?' selected':''}>Por despachar / en camino (${cuenta.activos})</option>
        <option value="entregados"${filtro==='entregados'?' selected':''}>Entregados (${cuenta.entregados})</option>
        <option value="anulados"${filtro==='anulados'?' selected':''}>Anulados (${cuenta.anulados})</option>
        <option value="todos"${filtro==='todos'?' selected':''}>Todos (${todos.length})</option></select>
      <button class="a-btn" onclick="addiFueraAbrir()" style="background:#1a1a1a">📋 Nuevo pedido por fuera</button></div>`
    +(l.length?'':'<div style="color:var(--gray);font-size:13px;padding:10px 0">No hay pedidos aquí. Usa "📋 Nuevo pedido por fuera" para agregar uno.</div>')
    +l.map(([id,gu])=>{ const d=gu.datos||{}, [et,bg,co]=addiFueraEstado(gu), conGuia=gu.guia&&!gu.cancelada, cerrado=/anulado|entregado/.test(gu.estadoFuera||'');
    return `<div style="border:1px solid var(--border);border-radius:14px;padding:12px 14px;margin-bottom:10px;font-size:12.5px">
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><b style="font-size:14px">${escHtml(d.cliente||'Cliente')}</b>
        <span style="background:${bg};color:${co};border-radius:20px;padding:3px 10px;font-weight:600;font-size:11.5px">${escHtml(et)}</span></div>
      <div style="color:var(--gray);margin:3px 0">${escHtml(id)}${gu.fecha?' · '+escHtml(new Date(gu.fecha).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})):''}${d.total?' · <b style="color:#1a1a1a">'+addiPesos(d.total)+'</b>':''}</div>
      <div style="margin:3px 0">📍 ${escHtml([d.direccion,d.complemento,d.barrio].filter(Boolean).join(', '))} · ${escHtml([d.ciudad,d.departamento].filter(Boolean).join(', '))}${d.telefono?' · 📱 '+escHtml(d.telefono):''}</div>
      ${(d.productos||[]).map(x=>`<div>📦 ${escHtml(x.cantidad+' × '+x.nombre)}</div>`).join('')}
      ${d.observacion?`<div style="color:var(--gray);margin-top:3px">📝 ${escHtml(d.observacion)}</div>`:''}
      ${gu.nota?`<div style="background:#faf8f6;border-radius:8px;padding:6px 9px;margin-top:6px">🗒️ ${escHtml(gu.nota)}</div>`:''}
      ${conGuia?`<div style="margin-top:6px">🚚 <b>${escHtml(gu.transportadora||'')}</b> · guía ${escHtml(gu.guia)}</div>`:''}
      <div id="rastreo-${escHtml(id)}"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        ${gu.estadoFuera!=='anulado'&&gu.pedido?btn(addiYaConfirmado(id)?'💬 Confirmado ✓':'💬 Confirmar al cliente',`addiConfirmarCliente(${ae(id)})`,';color:#128C7E;border-color:#128C7E'):''}
        ${gu.pedido&&gu.estadoFuera!=='anulado'&&(conGuia||gu.estadoFuera==='entregado')?btn(addiYaConfirmado(id,'entregado')?'📦 Entrega avisada ✓':'📦 Avisar entrega',`addiConfirmarCliente(${ae(id)},'entregado')`,';color:#128C7E;border-color:#128C7E'):''}
        ${gu.pedido&&(gu.estadoFuera!=='anulado'||gu.facturaNumero)?btn(gu.facturaNumero?'🧾 Factura '+escHtml(gu.facturaNumero):'🧾 Facturar',`addiFactura(${ae(id)})`):''}
        ${!conGuia&&!cerrado&&gu.pedido?btn('🚚 Crear guía',`abrirCotizarAddi(${ae(id)},_addiGuias[${ae(id)}].pedido)`,';background:#1a1a1a;color:#fff;border-color:#1a1a1a'):''}
        ${conGuia&&gu.etiqueta?`<a class="a-btn-outline" href="${escHtml(gu.etiqueta)}" target="_blank" rel="noopener" style="text-decoration:none;font-size:12px;padding:6px 10px">📄 Etiqueta</a>`:''}
        ${conGuia&&!gu.etiqueta&&gu.envioId?btn('🔄 Actualizar guía',`addiActualizarGuia(${ae(id)}).then(pintarFueraAddi)`):''}
        ${conGuia&&gu.envioId?btn('📍 Rastrear',`addiRastrearFuera(${ae(id)})`):''}
        ${!conGuia&&!cerrado?btn('🛵 Envío Artemisa',`addiFueraArtemisa(${ae(id)})`):''}
        ${gu.propia&&!gu.cancelada?btn('🏷️ Guía con QR',`addiGuiaArtemisa(${ae(id)})`):''}
        ${!cerrado?btn('✅ Entregado',`addiFueraMarcar(${ae(id)},'entregado')`):''}
        ${btn('🗒️ Nota',`addiFueraNota(${ae(id)})`)}
        ${conGuia&&!cerrado&&gu.envioId?btn('↩️ Cancelar guía',`addiCancelarGuia(${ae(id)}).then(pintarFueraAddi)`):''}
        ${gu.propia&&!cerrado?btn('↩️ Quitar Envío Artemisa',`addiFueraQuitarArtemisa(${ae(id)})`):''}
        ${!cerrado?btn('🗑️ Anular',`addiFueraMarcar(${ae(id)},'anulado')`,';color:#c53030'):btn('↺ Reabrir',`addiFueraMarcar(${ae(id)},'pendiente')`)}
      </div></div>`; }).join('');
}
// Envío Artemisa (lo entregas tú): misma guía con QR a WhatsApp que en los pedidos de VTEX
async function addiFueraArtemisa(id){
  const gu=_addiGuias[id]; if(!gu) return;
  const neg=await facturaNegocio(), tel=String(neg.telefono||'').replace(/\D/g,'').replace(/^57(?=3\d{9}$)/,'')||'3107809662';
  if(!confirm('¿Este pedido lo entregas tú (Envío Artemisa)?\n\nNúmero de seguimiento: '+tel)) return;
  const cambio={propia:true,transportadora:'Artemisa',servicio:'Entrega propia',guia:tel,cancelada:false,estadoFuera:'enviado',tgEnviada:false,rastreoUrl:'https://wa.me/57'+tel,fechaGuia:new Date().toISOString()};
  try{ await fdb.collection('guias').doc(id).set(cambio,{merge:true}); }catch(e){ showToast('No se pudo guardar','error'); return; }
  Object.assign(gu,cambio); pintarFueraAddi();
  addiGuiaArtemisa(id); // arma la guía con QR (y la manda a Telegram)
}
async function addiFueraQuitarArtemisa(id){
  const gu=_addiGuias[id]; if(!gu) return;
  if(!confirm('¿Quitar "Envío Artemisa" de este pedido? Podrás crear una guía con transportadora.')) return;
  const cambio={propia:false,transportadora:'',servicio:'',guia:'',rastreoUrl:'',estadoFuera:'pendiente',tgEnviada:false};
  try{ await fdb.collection('guias').doc(id).set(cambio,{merge:true}); }catch(e){ showToast('No se pudo guardar','error'); return; }
  Object.assign(gu,cambio); pintarFueraAddi();
}
async function addiFueraMarcar(id,estado){
  const gu=_addiGuias[id]; if(!gu) return;
  if(estado==='anulado'&&!confirm('¿Anular este pedido? Queda guardado en "Anulados" por si lo necesitas.')) return;
  const cambio={estadoFuera:estado}; if(estado==='entregado') cambio.fechaEntrega=new Date().toISOString();
  try{ await fdb.collection('guias').doc(id).set(cambio,{merge:true}); }catch(e){ showToast('No se pudo guardar','error'); return; }
  Object.assign(gu,cambio); pintarFueraAddi(); showToast(estado==='entregado'?'✅ Marcado como entregado':estado==='anulado'?'Pedido anulado':'Pedido reabierto','success');
}
async function addiFueraNota(id){
  const gu=_addiGuias[id]; if(!gu) return;
  const t=prompt('Nota de seguimiento (ej: "Cliente pide entregar después de las 3 pm"):',gu.nota||''); if(t===null) return;
  try{ await fdb.collection('guias').doc(id).set({nota:t.trim().slice(0,500)},{merge:true}); }catch(e){ showToast('No se pudo guardar','error'); return; }
  gu.nota=t.trim().slice(0,500); pintarFueraAddi();
}
async function addiRastrearFuera(id){ await addiRastrear(id); const html=(g('rastreo-'+id)||{}).innerHTML||''; pintarFueraAddi(); const b=g('rastreo-'+id); if(b) b.innerHTML=html; }

function pintarPedidosAddi(){
  pintarFueraAddi();
  const box=g('addi-lista'); if(!box) return;
  const verCanc=g('addi-cancelados')&&g('addi-cancelados').checked, q=(g('addi-buscar').value||'').toLowerCase().trim();
  const soloConf=!g('addi-ver')||g('addi-ver').value==='confirmadas';
  // Hoy / Ayer y hoy / Últimos 3 días: se cuentan por día del calendario (hora Colombia)
  const nDias=Number((g('addi-dias')||{}).value)||30, desdeDia=new Date(); desdeDia.setHours(0,0,0,0); desdeDia.setDate(desdeDia.getDate()-(nDias-1));
  const enRango=p=>nDias>3||!p.fecha||new Date(p.fecha)>=desdeDia;
  const lista=_addiPedidos.filter(p=>enRango(p)&&(verCanc||!addiCancelado(p.estado))&&(!soloConf||q||ADDI_CONFIRMADOS.includes(p.estado)||addiCancelado(p.estado))&&(!q||(p.id+' '+p.cliente).toLowerCase().includes(q)));
  const activa=id=>_addiGuias[id]&&!_addiGuias[id].cancelada;
  const sinGuia=lista.filter(p=>!activa(p.id)&&!addiCancelado(p.estado)).length;
  g('addi-cuenta').textContent=lista.length+' pedido(s) · '+sinGuia+' sin guía';
  box.innerHTML=lista.length?lista.map(p=>{
    const gu=activa(p.id)?_addiGuias[p.id]:null, guCanc=_addiGuias[p.id]&&_addiGuias[p.id].cancelada?_addiGuias[p.id]:null;
    const ult=gu&&gu.guia&&_addiUltAviso[gu.guia];
    return `<div style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:8px;background:#fff">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><b style="font-size:13.5px">${escHtml(p.cliente||'Cliente')}</b> <span style="font-size:12px;color:var(--gray)">· ${escHtml(p.id)}</span>
          <div style="font-size:11.5px;color:var(--gray)">${p.fecha?escHtml(new Date(p.fecha).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})):''} · ${p.items} producto(s) · <b style="color:#1a1a1a">${addiPesos(p.total)}</b></div></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${addiChip(p.estado==='window-to-cancel'?'✅ Venta confirmada':p.estadoTexto)}
          ${addiCancelado(p.estado)?'':`<button class="a-btn-outline" style="font-size:12px;padding:7px 12px;color:#128C7E;border-color:#128C7E" data-id="${escHtml(p.id)}" onclick="addiConfirmarCliente(this.dataset.id)" title="Abre WhatsApp con la confirmación del pedido para el cliente">${addiYaConfirmado(p.id)?'💬 Confirmado ✓':'💬 Confirmar al cliente'}</button>`}
          ${gu?addiChip(gu.propia?'🛵 Envío Artemisa':(gu.estadoEnvio||(ult&&ult.estadoEs)||'Guía creada')):(addiCancelado(p.estado)?'':`<button class="a-btn" style="font-size:12px;padding:7px 12px;background:#1a1a1a" data-id="${escHtml(p.id)}" onclick="abrirCotizarAddi(this.dataset.id)">🚚 Cotizar guía</button>
          <button class="a-btn-outline" style="font-size:12px;padding:7px 12px" data-id="${escHtml(p.id)}" onclick="addiEnvioPropio(this.dataset.id)" title="Lo entregas tú: transportadora Artemisa y tu número como seguimiento">🛵 Envío Artemisa</button>`)}</div>
      </div>
      ${addiProductosHtml(p)}
      ${gu?`<div style="font-size:12.5px;margin-top:8px;background:#faf8f6;border-radius:8px;padding:8px 10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        ${gu.propia?`<span>🛵 <b>Envío Artemisa</b> · entrega propia</span><span>Seguimiento: <b>${escHtml(gu.guia||'')}</b></span>`
          :`<span>🚚 <b>${escHtml(gu.transportadora||'')}</b>${gu.servicio?' · '+escHtml(gu.servicio):''} · ${addiPesos(gu.total)}</span>
        <span>Guía: <b>${escHtml(gu.guia||'generando…')}</b></span>`}
        ${gu.protegido?'<span style="color:#276749">🛡️ Asegurado</span>':''}
        <span style="display:flex;gap:6px;flex-wrap:wrap;margin-left:auto">
          ${gu.propia?'':gu.etiqueta?`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiVerGuia(this.dataset.id)">👁️ Ver guía</button>`:`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiActualizarGuia(this.dataset.id)">🔄 Actualizar guía</button>`}
          <button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiFactura(this.dataset.id)">🧾 ${gu.facturaNumero?'Factura '+escHtml(gu.facturaNumero):'Factura'}</button>
          <button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px;color:#128C7E;border-color:#128C7E" data-id="${escHtml(p.id)}" onclick="addiConfirmarCliente(this.dataset.id,'entregado')" title="Abre WhatsApp para avisarle al cliente que su pedido fue entregado">${addiYaConfirmado(p.id,'entregado')?'📦 Entrega avisada ✓':'📦 Avisar entrega'}</button>
          ${gu.propia?`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiGuiaArtemisa(this.dataset.id)">🏷️ Guía Artemisa</button>`:''}
          ${gu.vtexFacturado?(gu.entregado?`<span style="font-size:11.5px;color:#276749;align-self:center">📦 Entregado ${escHtml(new Date(gu.entregado.fecha).toLocaleDateString('es-CO'))}</span>`
            :`<span style="font-size:11.5px;color:#276749;align-self:center">✅ Facturado en VTEX</span> <button class="a-btn" style="font-size:11.5px;padding:5px 12px;background:#276749" data-id="${escHtml(p.id)}" onclick="addiConfirmarEntrega(this.dataset.id)">📦 Confirmar entrega</button>`):`<button class="a-btn" style="font-size:11.5px;padding:5px 12px;background:#f71963" data-id="${escHtml(p.id)}" onclick="addiFacturarVtex(this.dataset.id)">✅ Facturar</button>`}
          ${gu.propia?(gu.vtexFacturado?'':`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px;color:#c53030;border-color:#f1c0c0" data-id="${escHtml(p.id)}" onclick="addiQuitarEnvioPropio(this.dataset.id)">↩️ Quitar envío Artemisa</button>`):`
          <button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiRastrear(this.dataset.id)">📍 Rastrear</button>
          ${gu.protegido?'':`<button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-id="${escHtml(p.id)}" onclick="addiProteger(this.dataset.id)">🛡️ Asegurar</button>`}
          <button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px;color:#c53030;border-color:#f1c0c0" data-id="${escHtml(p.id)}" onclick="addiCancelarGuia(this.dataset.id)">❌ Cancelar guía</button>`}
        </span>
      </div>
      ${ult?`<div style="font-size:11.5px;color:var(--gray);margin-top:6px">🔔 Último aviso: <b>${escHtml(ult.estadoEs||ult.estado)}</b>${ult.detalle?' · '+escHtml(ult.detalle):''} · ${escHtml(new Date(ult.fecha).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'}))}</div>`:''}
      <div class="addi-rastreo" id="rastreo-${escHtml(p.id)}"></div>`:''}
      ${guCanc?`<div style="font-size:11.5px;color:var(--gray);margin-top:6px">Guía ${escHtml(guCanc.guia||'')} de ${escHtml(guCanc.transportadora||'')} cancelada.</div>`:''}
    </div>`; }).join(''):(/^[A-Za-z0-9-]{6,}$/.test(q)
      ?`<div style="font-size:13px;color:var(--gray)">No está en la lista. VTEX a veces tarda unos minutos en mostrar los pedidos nuevos.<br><button class="a-btn" style="margin-top:10px;background:#1a1a1a" onclick="addiBuscarPedido()">🔎 Buscar el pedido directo en VTEX</button></div>`
      :'<div style="font-size:13px;color:var(--gray)">No hay pedidos en ese periodo.</div>');
}
// Qué pidió el cliente en Addi/VTEX: foto, cantidad y nombre
function addiProductosHtml(p){
  const l=Array.isArray(p.productos)?p.productos:[]; if(!l.length) return '';
  return '<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">'+l.map(x=>
    `<div style="display:flex;align-items:center;gap:10px">${/^https:\/\//.test(x.img||'')?`<img src="${escHtml(x.img)}" alt="" loading="lazy" style="width:46px;height:46px;object-fit:cover;border-radius:8px;border:1px solid var(--border);background:#faf8f6;flex-shrink:0">`:'<span style="width:46px;height:46px;border-radius:8px;background:#faf8f6;display:flex;align-items:center;justify-content:center;flex-shrink:0">📦</span>'}
      <span style="font-size:12.5px;line-height:1.3"><b>${Number(x.q)||1} ×</b> ${escHtml(x.n||'')}</span></div>`).join('')+'</div>';
}
// ── Revisión de la dirección (se actualiza mientras escribes) ──
const ADDI_PREFIJO_CP={antioquia:'05',atlantico:'08',bogota:'11',bolivar:'13',boyaca:'15',caldas:'17',caqueta:'18',cauca:'19',cesar:'20',cordoba:'23',cundinamarca:'25',choco:'27',huila:'41','la guajira':'44',guajira:'44',magdalena:'47',meta:'50',narino:'52','norte de santander':'54',quindio:'63',risaralda:'66',santander:'68',sucre:'70',tolima:'73','valle del cauca':'76',valle:'76',arauca:'81',casanare:'85',putumayo:'86','san andres':'88',amazonas:'91',guainia:'94',guaviare:'95',vaupes:'97',vichada:'99'};
function addiRevisarDireccion(){
  if(!g('am-dir')) return;
  const n=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
  const dir=g('am-dir').value.trim(), ciu=n(g('am-ciudad').value), dep=n(g('am-dep').value), cp=g('am-cp').value.replace(/\s/g,''), tel=g('am-tel').value.replace(/\D/g,''), mail=g('am-email').value.trim();
  const rural=/vereda|finca|km\b|kil[oó]metro|corregimiento|parcela|hacienda/i.test(dir);
  const av=[];
  if(dir.length<8) av.push('La dirección es muy corta.');
  else if(!/\d/.test(dir)) av.push('La dirección no tiene números de calle ni de placa.');
  else if(!rural&&!/#\s*\d+\s*[A-Za-z]?\s*(bis)?\s*[A-Za-z]?\s*-\s*\d+/i.test(dir)) av.push('No veo la placa completa (ej. "# 8B-69"). Confirma con el cliente.');
  if(rural) av.push('Parece una dirección rural: confirma con el cliente cómo llegar y agrégalo en puntos de referencia.');
  if(!rural&&_addiPed&&_addiPed._ordenada===false&&!/#/.test(dir)) av.push('No pude ordenar esta dirección automáticamente: revísala.');
  if(!ciu) av.push('Falta la ciudad.');
  if(!cp) av.push('Falta el código postal.');
  else{
    const pref=/bogot/.test(ciu)?'11':ADDI_PREFIJO_CP[dep];
    if(pref&&cp.slice(0,2)!==pref) av.push('El código postal '+cp+' no parece de '+(/bogot/.test(ciu)?'Bogotá':g('am-dep').value)+' (debería empezar por '+pref+').');
  }
  if(tel&&!/^3\d{9}$/.test(tel)&&!/^60\d{8}$/.test(tel)) av.push('El teléfono no parece un celular colombiano (10 números que empiezan por 3).');
  if(!tel) av.push('Falta el teléfono.');
  if(/ct\.vtex\.com\.br/i.test(mail)) av.push('El correo es el oculto de VTEX: si el cliente dejó otro en la observación, úsalo.');
  g('am-avisos').innerHTML=av.length?`<div style="background:#fff4e5;border-left:3px solid #e8912c;border-radius:8px;padding:8px 10px;margin-top:8px;font-size:12px;color:#8a4b00"><b>⚠️ Revisa la dirección</b><br>${av.map(x=>'• '+escHtml(x)).join('<br>')}</div>`
    :'<div style="font-size:11.5px;color:#276749;margin-top:6px">✓ La dirección se ve completa.</div>';
  // Así quedará la referencia en la guía (Skydropx permite 40 letras)
  const ref=[g('am-comp').value,g('am-barrio').value,g('am-ref').value].map(x=>x.trim()).filter(Boolean).join(', ');
  const cortada=ref.length>40;
  g('am-refprev').innerHTML=ref?`<span style="color:${cortada?'#c53030':'var(--gray)'}">En la guía: "<b>${escHtml(ref.slice(0,40))}</b>${cortada?'…':''}" (${Math.min(ref.length,40)}/40)${cortada?' · se corta: deja primero lo más importante':''}</span>`:'';
}

// ── Saldo y avisos ──
async function addiCargarSaldo(){
  const el=g('addi-saldo'); if(!el) return;
  const r=await addiLlamar('sky_saldo');
  if(!g('addi-saldo')) return;
  if(r.ok){ el.textContent='💰 Saldo Skydropx: '+addiPesos(r.saldo); const bajo=r.saldo<20000; el.style.background=bajo?'#fff0f0':'#eafbf0'; el.style.color=bajo?'#c53030':'#276749'; if(bajo) el.textContent+=' · recarga'; }
  else { el.textContent='💰 Saldo: no disponible'; el.title=r.mensaje||''; el.style.background='#f3efed'; el.style.color='var(--gray)'; }
}
async function addiCargarAvisos(){
  const r=await addiLlamar('sky_avisos');
  _addiAvisos=(r.ok&&r.avisos)||[]; _addiUltAviso={};
  _addiAvisos.forEach(a=>{ if(a.guia&&!_addiUltAviso[a.guia]) _addiUltAviso[a.guia]=a; });
  // Guarda el último estado en cada guía
  Object.keys(_addiGuias).forEach(id=>{ const gu=_addiGuias[id]; const u=gu&&gu.guia&&_addiUltAviso[gu.guia]; if(u&&u.estadoEs&&gu.estadoEnvio!==u.estadoEs){ gu.estadoEnvio=u.estadoEs; fdb.collection('guias').doc(id).set({estadoEnvio:u.estadoEs},{merge:true}).catch(()=>{}); } });
  const nov=_addiAvisos.filter(a=>/novedad|intento|devuel/i.test(a.estadoEs)&&Date.now()-new Date(a.fecha)<3*864e5).length;
  if(g('addi-navisos')) g('addi-navisos').innerHTML=nov?`<b style="background:#c53030;color:#fff;border-radius:10px;padding:0 6px;margin-left:4px">${nov}</b>`:'';
  if(_addiPedidos.length) pintarPedidosAddi();
}
async function addiVerAvisos(){
  const w=await addiLlamar('sky_webhook_url');
  addiModalSimple('🔔 Avisos de Skydropx',`
    ${_addiAvisos.length?_addiAvisos.slice(0,40).map(a=>`<div style="border-bottom:1px solid #f3efed;padding:8px 0;font-size:12.5px"><b>${escHtml(a.estadoEs||a.estado)}</b> · Guía ${escHtml(a.guia)}<span style="float:right;color:var(--gray);font-size:11.5px">${escHtml(new Date(a.fecha).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'}))}</span>${a.detalle?'<div style="color:var(--gray)">'+escHtml(a.detalle)+'</div>':''}</div>`).join('')
      :'<div style="font-size:13px;color:var(--gray)">Todavía no han llegado avisos.</div>'}
    <details style="margin-top:14px"><summary style="cursor:pointer;font-size:12.5px;color:var(--primary)">¿Cómo activo los avisos automáticos?</summary>
      <div style="font-size:12.5px;margin-top:8px;line-height:1.5">1. Escribe a <b>holacolombia@skydropx.com</b> pidiendo activar los <b>webhooks</b> de seguimiento de envíos para tu cuenta.<br>
      2. Pásales esta URL (es privada, no la publiques):<br>
      ${w.ok?`<input readonly value="${escHtml(w.url)}" onclick="this.select()" style="width:100%;margin-top:6px;padding:7px 9px;border:1px solid var(--border);border-radius:8px;font-size:11px">`:`<span style="color:#c53030">${escHtml(w.mensaje||'No se pudo generar la URL')}</span>`}<br>
      3. Cuando un envío tenga una novedad (no entregado, devolución…) te llega un correo y aparece aquí.</div></details>`);
}
function addiModalSimple(titulo,html,ancho){
  let ov=g('addi-modal2'); if(ov) ov.remove();
  ov=document.createElement('div'); ov.id='addi-modal2';
  ov.style.cssText='position:fixed;inset:0;background:rgba(26,26,26,.45);backdrop-filter:blur(4px);z-index:830;display:flex;align-items:center;justify-content:center;padding:14px';
  ov.innerHTML=`<div style="background:#fff;border-radius:20px;width:100%;max-width:${ancho||560}px;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)">
    <div style="padding:16px 20px 10px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:16px">${titulo}</b>
      <button onclick="g('addi-modal2').remove()" style="border:none;background:#f3efed;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:18px">×</button></div>
    <div id="am2-cuerpo" style="overflow-y:auto;padding:10px 20px 18px;flex:1">${html}</div></div>`;
  ov.addEventListener('click',e=>{ if(e.target===ov) ov.remove(); });
  document.body.appendChild(ov);
}

// ── Ver la guía dentro del panel ──
async function addiVerGuia(id){
  const gu=_addiGuias[id]; if(!gu||!gu.etiqueta){ showToast('La etiqueta aún no está lista','error'); return; }
  const nombre='guia-'+(gu.guia||id)+'.pdf';
  addiModalSimple('📄 Guía '+escHtml(gu.guia||''),`
    <div style="font-size:12.5px;margin-bottom:10px">🚚 <b>${escHtml(addiNombreTransportadora(gu.transportadora))}</b>${gu.servicio?' · '+escHtml(gu.servicio):''} · ${escHtml(gu.cliente||'')} · ${escHtml(gu.ciudad||'')}</div>
    <div id="am2-visor" style="height:62vh;border:1px solid var(--border);border-radius:10px;background:#f7f7f7;display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--gray)">Cargando la guía…</div>
    <div id="am2-botones" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;justify-content:flex-end"></div>`,820);
  // Skydropx no deja mostrar su PDF incrustado: se descarga por el Apps Script y se muestra desde aquí
  const r=await addiLlamar('sky_etiqueta',{url:gu.etiqueta});
  const visor=g('am2-visor'), bot=g('am2-botones'); if(!visor) return;
  if(!r.ok){
    visor.innerHTML=`<div style="text-align:center;padding:20px">${escHtml(r.mensaje||'No se pudo cargar la guía.')}<br><a href="${escHtml(gu.etiqueta)}" target="_blank" rel="noopener" class="a-btn" style="display:inline-block;margin-top:12px;background:#1a1a1a;text-decoration:none">↗ Abrir en Skydropx</a></div>`; return;
  }
  const bin=atob(r.base64), arr=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
  const blobUrl=URL.createObjectURL(new Blob([arr],{type:r.tipo||'application/pdf'}));
  visor.innerHTML=`<iframe src="${blobUrl}" title="Guía" style="width:100%;height:100%;border:none;border-radius:10px"></iframe>`;
  bot.innerHTML=`<a href="${blobUrl}" target="_blank" rel="noopener" class="a-btn-outline" style="text-decoration:none">↗ Abrir para imprimir</a>
    <a href="${blobUrl}" download="${escHtml(nombre)}" class="a-btn" style="background:#1a1a1a;text-decoration:none">⬇️ Descargar PDF</a>`;
}
function addiNombreTransportadora(t){
  const k=String(t||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return {interrapidisimo:'Interrapidísimo',coordinadora:'Coordinadora',servientrega:'Servientrega',envia:'Envía',enviamercancia:'Envía Mercancía',ninetynineminutes:'99 Minutos','99minutos':'99 Minutos',tcc:'TCC',deprisa:'Deprisa'}[k]||(t?String(t).charAt(0).toUpperCase()+String(t).slice(1):'');
}

// ══ FACTURA DEL PEDIDO (mismo diseño de la factura de Artemisa) ══
const FACTURA_NEGOCIO_DEF={nombre:'ARTEMISA',lema:'Belleza & Cuidado Personal',nit:'1012448143-3',telefono:'310 780 9662',correo:'contactoartemisajyc@gmail.com',ciudad:'Bogotá, Colombia',whatsapp:'310 780 9662',metodoPago:'Addi'};
let _jspdfLib=null;
function cargarJsPDF(){
  if(window.jspdf&&window.jspdf.jsPDF) return Promise.resolve();
  if(_jspdfLib) return _jspdfLib;
  _jspdfLib=new Promise((ok,mal)=>{ const sc=document.createElement('script'); sc.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    sc.onload=()=>ok(); sc.onerror=()=>{ _jspdfLib=null; mal(new Error('jspdf')); }; document.head.appendChild(sc); });
  return _jspdfLib;
}
async function facturaNegocio(){
  try{ const d=await fdb.collection('config').doc('facturacion').get(); return Object.assign({},FACTURA_NEGOCIO_DEF,(d.exists&&d.data().negocio)||{}); }catch(e){ return Object.assign({},FACTURA_NEGOCIO_DEF); }
}
// Consecutivo del día: ART-AAAAMMDD-01, -02…
async function facturaSiguienteNumero(){
  const hoy=_fechaLocal().replace(/-/g,'');
  let n=1;
  try{
    const ref=fdb.collection('config').doc('facturacion'); const d=await ref.get(); const c=(d.exists&&d.data().consecutivo)||{};
    n=c.dia===hoy?(Number(c.n)||0)+1:1;
    await ref.set({consecutivo:{dia:hoy,n}},{merge:true});
  }catch(e){}
  return 'ART-'+hoy+'-'+String(n).padStart(2,'0');
}
const facturaTitulo=t=>String(t||'').toLowerCase().replace(/(^|\s|-)(\S)/g,(m,a,b)=>a+b.toUpperCase());
async function addiFactura(id){
  const gu=_addiGuias[id]; if(!gu){ showToast('Primero crea la guía','error'); return; }
  showToast('Armando la factura…','success');
  try{ await cargarJsPDF(); }catch(e){ showToast('No se pudo cargar el generador de PDF. Revisa tu conexión.','error'); return; }
  const r=gu.manual&&gu.pedido?{ok:true,pedido:JSON.parse(JSON.stringify(gu.pedido))}:await addiLlamar('addi_pedido',{pedidoId:id}); // pedido por fuera: los datos ya están guardados
  if(!r.ok){ showToast(r.mensaje||'No se pudo leer el pedido','error'); return; }
  const p=r.pedido, neg=await facturaNegocio();
  if(gu.manual&&!(await addiFueraPrecios(id,p))) return;
  let numero=gu.facturaNumero, fecha=gu.facturaFecha;
  if(!numero){ numero=await facturaSiguienteNumero(); fecha=new Date().toISOString();
    try{ await fdb.collection('guias').doc(id).set({facturaNumero:numero,facturaFecha:fecha},{merge:true}); }catch(e){}
    gu.facturaNumero=numero; gu.facturaFecha=fecha; }
  const d=p.direccion;
  const datos={ numero, fecha:new Date(fecha).toLocaleDateString('es-CO',{day:'2-digit',month:'2-digit',year:'numeric'}),
    cliente:(p.cliente.nombre||d.receptor||'').toUpperCase(), documento:p.cliente.documento||'', telefono:p.cliente.telefono||'',
    direccion:[d.calle,d.complemento,d.barrio,facturaTitulo(p.ciudadVtex||d.ciudad),facturaTitulo(p.departamentoVtex||d.departamento)].filter(Boolean).join(', '),
    metodo:neg.metodoPago||'Addi', guia:gu.guia&&!gu.cancelada?addiNombreTransportadora(gu.transportadora)+'/ #'+gu.guia:'Por despachar',
    items:p.items.map(i=>({desc:i.nombre,cant:Number(i.cantidad)||1,unit:Number(i.precio)||0})),
    envio:Number(p.envioCobrado)||0, descuento:Math.abs(Number(p.descuentos)||0) };
  const doc=facturaPDF(neg,datos);
  const blob=doc.output('blob'), nombreArchivo='Factura_'+numero+'.pdf';
  // Se sube a Firebase Storage con un nombre difícil de adivinar y se obtiene un link para compartir
  let link='';
  try{
    if(window.firebase&&firebase.storage){
      const azar=Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,8);
      const ref=firebase.storage().ref().child('facturas/'+numero+'_'+azar+'.pdf');
      await ref.put(blob,{contentType:'application/pdf',contentDisposition:'inline; filename="'+nombreArchivo+'"'});
      const largo=await ref.getDownloadURL();
      // Link corto con tu dominio: artemisabeauty.com/f/CODIGO (el código es aleatorio e imposible de adivinar)
      let codigo=gu.facturaCodigo;
      if(!codigo){ const b=new Uint8Array(10); crypto.getRandomValues(b); codigo=Array.from(b,x=>'abcdefghijkmnpqrstuvwxyz23456789'[x%32]).join(''); }
      await fdb.collection('linksFactura').doc(codigo).set({url:largo,numero,fecha:new Date().toISOString()});
      link='https://www.artemisabeauty.com/f/'+codigo;
      gu.facturaUrl=largo; gu.facturaCodigo=codigo; gu.facturaCorto=link;
      const totalFact=datos.items.reduce((t,i)=>t+i.cant*i.unit,0)+datos.envio-datos.descuento;
      gu.facturaTotal=totalFact; gu.facturaCliente=datos.cliente;
      await fdb.collection('guias').doc(id).set({facturaUrl:largo,facturaCodigo:codigo,facturaCorto:link,facturaTotal:totalFact,facturaCliente:datos.cliente,pedidoId:id},{merge:true});
    }
  }catch(e){ console.warn('factura storage',e); }
  addiMostrarFactura(numero,link,URL.createObjectURL(blob),nombreArchivo,datos);
  pintarPedidosAddi();
}
// Pedido por fuera sin precios (la IA no los encontró): se preguntan antes de facturar y quedan guardados
async function addiFueraPrecios(id,p){
  const items=p.items||[]; let cambio=false;
  for(const i of items){
    if(Number(i.precio)>0) continue;
    const solo=items.length===1, sug=solo&&p.total?Math.round((Number(p.total)-(Number(p.envioCobrado)||0))/(Number(i.cantidad)||1)):'';
    const t=prompt('Falta el precio para la factura.\n\nPrecio por unidad de:\n'+(Number(i.cantidad)||1)+' × '+i.nombre,sug>0?String(sug):'');
    if(t===null) return false;
    const v=Math.round(Number(String(t).replace(/[^\d]/g,''))||0);
    if(!v){ showToast('Escribe un precio válido','error'); return false; }
    i.precio=v; cambio=true;
  }
  if(cambio){ const gu=_addiGuias[id]; gu.pedido.items=items.map(i=>Object.assign({},i)); gu.datos=addiFueraDatos(gu.pedido);
    try{ await fdb.collection('guias').doc(id).set({pedido:gu.pedido,datos:gu.datos},{merge:true}); }catch(e){} }
  return true;
}
// ══ CONFIRMAR AL CLIENTE POR WHATSAPP (pedidos de VTEX/Addi y pedidos por fuera) ══
function addiYaConfirmado(id,tipo){ try{ return !!JSON.parse(localStorage.getItem(tipo==='entregado'?'addiEntCli':'addiConfCli')||'{}')[id]; }catch(e){ return false; } }
async function addiConfirmarCliente(id,tipo){
  const gu=_addiGuias[id];
  const w=window.open('about:blank','_blank'); // se abre de una vez: si se abre después de esperar, el navegador lo bloquea
  const falla=t=>{ try{ if(w) w.close(); }catch(e){} showToast(t,'error'); };
  let p=null;
  if(gu&&gu.manual&&gu.pedido) p=gu.pedido;
  else { showToast('Leyendo el pedido…','success'); const r=await addiLlamar('addi_pedido',{pedidoId:id}); if(!r.ok) return falla(r.mensaje||'No se pudo leer el pedido'); p=r.pedido; }
  const c=p.cliente||{}, d=p.direccion||{};
  let tel=String(c.telefono||'').replace(/\D/g,'');
  if(!tel) return falla('Este pedido no tiene celular del cliente');
  if(!/^57\d{10}$/.test(tel)) tel='57'+tel.replace(/^0+/,'');
  const neg=await facturaNegocio();
  const completo=String(d.receptor||c.nombre||'').trim(), nombre=facturaTitulo(completo.split(/\s+/)[0]||'');
  const items=(p.items||[]).map(i=>'• '+(Number(i.cantidad)||1)+' × '+i.nombre).join('\n');
  const dir=[d.calle,d.complemento,d.barrio,facturaTitulo(p.ciudadVtex||d.ciudad||''),facturaTitulo(p.departamentoVtex||d.departamento||'')].filter(Boolean).join(', ').replace(/D\.c\./g,'D.C.');
  const conGuia=gu&&gu.guia&&!gu.cancelada, num=p.manual?String(p.numero||''):id;
  const envio=!conGuia?'':gu.propia?'🛵 *Envío:* te lo entregamos directamente nosotros\n'
    :'🚚 *Envío:* '+addiNombreTransportadora(gu.transportadora)+' · guía *'+gu.guia+'*\n'+(/^https:\/\//.test(gu.rastreoUrl||'')?'🔎 Síguelo aquí: '+gu.rastreoUrl+'\n':'');
  const msg=tipo==='entregado'
   ?'¡Hola'+(nombre?' '+nombre:'')+'! 🌸\n\n'+
    'Tu pedido'+(num?' *#'+num+'*':'')+' quedó *entregado* ✅'+(dir?'\n📍 En: '+dir:'')+'\n\n'+
    (items?'🛍️ *Recibiste:*\n'+items+'\n\n':'')+
    '¡Gracias por tu compra en *Artemisa Beauty*! 💕 Esperamos que lo disfrutes mucho.\n\n'+
    'Si tienes dudas sobre cómo usar tu producto o algo no llegó bien, escríbenos por aquí y te ayudamos 💬\n\n'+
    '🛍️ Conoce todos nuestros productos aquí:\nhttps://www.artemisabeauty.com\n\n'+
    'Con cariño,\n*Artemisa Beauty* 🌿✨'
   :'¡Hola'+(nombre?' '+nombre:'')+'! 🌸\n\n'+
    'Gracias por tu compra en *Artemisa Beauty* 💕 Tu pedido'+(num?' *#'+num+'*':'')+' quedó *confirmado* y ya lo estamos preparando con mucho cariño.\n\n'+
    (items?'🛍️ *Tu pedido:*\n'+items+'\n\n':'')+
    (Number(p.total)?'💰 *Total:* '+addiPesos(p.total)+'\n':'')+
    '💳 *Pago:* '+(neg.metodoPago||'Addi')+'\n'+
    (dir?'📍 *Entrega en:* '+dir+'\n':'')+
    (completo?'👤 *Recibe:* '+facturaTitulo(completo)+' · 📱 '+tel.replace(/^57/,'')+'\n':'')+
    envio+'\n'+
    'Por favor revisa que la dirección y el celular estén bien ✅ Si hay que corregir algo, respóndenos por aquí'+(conGuia?'.':' antes del despacho. Te enviaremos el número de guía apenas salga tu pedido 🚚')+'\n\n'+
    '🛍️ Visita nuestra tienda: https://www.artemisabeauty.com\n\n'+
    'Con cariño,\n*Artemisa Beauty* 🌿✨';
  const url='https://wa.me/'+tel+'?text='+encodeURIComponent(msg);
  if(w) w.location.href=url; else window.open(url,'_blank');
  try{ const kk=tipo==='entregado'?'addiEntCli':'addiConfCli', k=JSON.parse(localStorage.getItem(kk)||'{}'); k[id]=Date.now(); const ks=Object.keys(k); if(ks.length>500) ks.sort((a,b)=>k[a]-k[b]).slice(0,ks.length-500).forEach(x=>delete k[x]); localStorage.setItem(kk,JSON.stringify(k)); }catch(e){}
  pintarPedidosAddi();
}
// ══ FACTURAR EN VTEX: número + link de la factura + guía + link de seguimiento, en un solo envío ══
// Páginas oficiales de rastreo (se usan si Skydropx no da un link propio). Se pueden corregir antes de enviar.
const ADDI_RASTREO_TRANSP={interrapidisimo:'https://www.interrapidisimo.com/sigue-tu-envio/',coordinadora:'https://coordinadora.com/rastreo/rastreo-de-guia/',
  servientrega:'https://www.servientrega.com/wps/portal/rastreo-envio',envia:'https://envia.co/',tcc:'https://tcc.com.co/courier/mensajeria/rastrear-envio/'};
// Envío propio (lo entregas tú): transportadora "Artemisa", seguimiento = tu celular, link = tu WhatsApp
async function addiEnvioPropio(id){
  const neg=await facturaNegocio();
  const tel=String(neg.telefono||'').replace(/\D/g,'').replace(/^57(?=3\d{9}$)/,'')||'3107809662';
  if(!confirm('¿Marcar este pedido como "Envío Artemisa" (lo entregas tú)?\n\nTransportadora: Artemisa\nNúmero de seguimiento: '+tel)) return;
  const gu={propia:true,transportadora:'Artemisa',servicio:'Entrega propia',guia:tel,total:0,cancelada:false,fecha:new Date().toISOString(),rastreoUrl:'https://wa.me/57'+tel};
  try{ await fdb.collection('guias').doc(id).set(gu); }catch(e){ showToast('No se pudo guardar','error'); return; }
  _addiGuias[id]=gu; pintarPedidosAddi();
  showToast('Listo ✓ Envío Artemisa. Ahora genera la 🧾 Factura y luego ✅ Facturar.','success');
}
async function addiQuitarEnvioPropio(id){
  if(!confirm('¿Quitar "Envío Artemisa" de este pedido? Podrás cotizar una guía normal.')) return;
  try{ await fdb.collection('guias').doc(id).delete(); }catch(e){ showToast('No se pudo quitar','error'); return; }
  delete _addiGuias[id]; pintarPedidosAddi(); showToast('Quitado ✓','success');
}
async function addiFacturarVtex(id){
  const gu=_addiGuias[id]; if(!gu){ showToast('Primero crea la guía','error'); return; }
  if(!gu.facturaNumero||!gu.facturaCorto){ showToast('Primero genera la factura (botón 🧾 Factura) para tener el número y el link','error'); return; }
  let rastreo=gu.rastreoUrl||'';
  if(!rastreo&&gu.envioId&&!gu.propia){
    showToast('Buscando el link de seguimiento…','success');
    const c=await addiLlamar('sky_consultar',{envioId:gu.envioId});
    if(c.ok&&c.rastreoUrl) rastreo=c.rastreoUrl;
  }
  if(!rastreo){ const k=String(gu.transportadora||'').toLowerCase().replace(/[^a-z]/g,''); rastreo=Object.keys(ADDI_RASTREO_TRANSP).filter(x=>k.includes(x)).map(x=>ADDI_RASTREO_TRANSP[x])[0]||''; }
  const inp='width:100%;padding:9px 11px;border:1px solid var(--border);border-radius:9px;font-size:13px;font-family:inherit;box-sizing:border-box';
  const lbl='display:block;font-size:12px;color:var(--gray);margin:10px 0 4px';
  addiModalSimple('🟣 Facturar en VTEX',`
    <div style="font-size:12.5px;color:var(--gray)">Pedido <b style="color:#1a1a1a">${escHtml(id)}</b>. Revisa los datos. Al tocar <b>Facturar</b> el panel hace en VTEX:<br>
      <b style="color:#1a1a1a">1.</b> Iniciar preparación &nbsp;→&nbsp; <b style="color:#1a1a1a">2.</b> Facturar (una sola factura con número, link, guía y seguimiento).</div>
    <div id="vf-pasos" style="font-size:12.5px;margin-top:8px"></div>
    <label style="${lbl}">Número de factura</label><input id="vf-num" value="${escHtml(gu.facturaNumero)}" style="${inp}">
    <label style="${lbl}">Link de la factura</label><input id="vf-url" value="${escHtml(gu.facturaCorto)}" style="${inp}">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px">
      <div><label style="${lbl}">Transportadora en VTEX</label><input id="vf-trans" value="Transportadora estándar" readonly title="VTEX solo acepta la transportadora del pedido" style="${inp};background:#f6f4f2;color:var(--gray)">
        <div style="font-size:10.5px;color:var(--gray);margin-top:3px">Real: ${escHtml(addiNombreTransportadora(gu.transportadora))} (va en tu factura PDF)</div></div>
      <div><label style="${lbl}">Número de guía (seguimiento)</label><input id="vf-guia" value="${escHtml(gu.guia||'')}" style="${inp}"></div>
    </div>
    <label style="${lbl}">Link para seguir la guía</label><input id="vf-rastreo" value="${escHtml(rastreo)}" placeholder="https://…" style="${inp}">
    <div style="font-size:11px;color:var(--gray);margin-top:4px">Ábrelo una vez para confirmar que es la página de rastreo correcta. <a href="#" onclick="const u=g('vf-rastreo').value;if(/^https:\/\//.test(u))window.open(u,'_blank','noopener');return false" style="color:var(--primary)">Probar link ↗</a></div>
    <div id="vf-msg" style="margin-top:10px"></div>
    <div style="background:#fff8e1;color:#8a6d00;border-radius:10px;padding:9px 12px;font-size:12px;margin-top:10px">⚠️ Después de facturar, VTEX ya no deja cambiar el estado del pedido. Revisa que todo esté bien.</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button class="a-btn-outline" onclick="g('addi-modal2').remove()">Cancelar</button>
      <button class="a-btn" id="vf-enviar" data-id="${escHtml(id)}" onclick="addiEnviarFacturaVtex(this.dataset.id)" style="background:#f71963">✅ Facturar</button>
    </div>`,520);
}
async function addiEnviarFacturaVtex(id){
  const v=k=>String((g(k)||{}).value||'').trim();
  const d={pedidoId:id,numero:v('vf-num'),url:v('vf-url'),transportadora:v('vf-trans'),guia:v('vf-guia'),rastreoUrl:v('vf-rastreo')};
  const msg=t=>{ g('vf-msg').innerHTML=`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:9px 12px;font-size:12.5px">${t}</div>`; };
  if(!/^[A-Za-z0-9._-]{3,40}$/.test(d.numero)) return msg('Revisa el número de factura (solo letras, números, punto o guion).');
  if(!/^https:\/\//.test(d.url)) return msg('El link de la factura debe empezar por https://');
  if(d.rastreoUrl&&!/^https:\/\//.test(d.rastreoUrl)) return msg('El link de seguimiento debe empezar por https://');
  if(!d.guia) return msg('Falta el número de guía.');
  const b=g('vf-enviar'); b.disabled=true; g('vf-msg').innerHTML='';
  const pasos=g('vf-pasos'), paso=(n,t,ok)=>`<div style="color:${ok===false?'#b42318':ok?'#276749':'var(--gray)'}">${ok===false?'❌':ok?'✅':'⏳'} ${n}. ${t}</div>`;
  // Paso 1: iniciar preparación
  b.textContent='Iniciando preparación…'; pasos.innerHTML=paso(1,'Iniciar preparación…');
  const r1=await addiLlamar('addi_preparar',{pedidoId:id});
  if(!g('addi-modal2')) return;
  if(!r1.ok){ b.disabled=false; b.textContent='✅ Facturar'; pasos.innerHTML=paso(1,'Iniciar preparación',false); return msg('❌ '+escHtml(r1.mensaje||'VTEX no dejó iniciar la preparación.')); }
  pasos.innerHTML=paso(1,'Preparación iniciada'+(r1.yaEstaba?' (ya estaba)':''),true)+paso(2,'Facturando…');
  // Paso 2: facturar con guía y seguimiento
  b.textContent='Facturando…';
  const r=await addiLlamar('addi_facturar',d);
  if(!g('addi-modal2')) return;
  if(!r.ok){ b.disabled=false; b.textContent='✅ Facturar'; pasos.innerHTML=paso(1,'Preparación iniciada',true)+paso(2,'Facturar',false); return msg('❌ '+escHtml(r.mensaje||'VTEX no aceptó la factura.')); }
  const gu=_addiGuias[id]; const info={fecha:new Date().toISOString(),numero:d.numero,guia:d.guia,rastreoUrl:d.rastreoUrl};
  gu.vtexFacturado=info; gu.rastreoUrl=d.rastreoUrl;
  try{ await fdb.collection('guias').doc(id).set({vtexFacturado:info,rastreoUrl:d.rastreoUrl},{merge:true}); }catch(e){}
  g('addi-modal2').remove();
  if(r.mensaje) addiModalSimple('🟣 Facturado en VTEX','<div style="font-size:13px">✅ La factura quedó en VTEX.</div><div style="background:#fff8e1;color:#8a6d00;border-radius:10px;padding:9px 12px;font-size:12.5px;margin-top:10px">⚠️ '+escHtml(r.mensaje)+'</div>',460);
  else showToast(r.yaEstaba?'Esta factura ya estaba en VTEX; se actualizó el rastreo ✓':'Facturado en VTEX ✓ con guía y seguimiento','success');
  pintarPedidosAddi();
}
// ══ PESTAÑAS DE "PEDIDOS ADDI": Pedidos · Facturas emitidas · Pagos de Addi ══
function addiVista(v){
  ['pedidos','fuera','facturas','pagos'].forEach(x=>{ const el=g('addi-vista-'+x); if(el) el.style.display=x===v?'':'none'; });
  document.querySelectorAll('#addi-tabs button').forEach(b=>{ b.className=b.dataset.v===v?'a-btn':'a-btn-outline'; });
  if(v==='facturas') cargarFacturasAddi();
  if(v==='pagos') cargarPagosAddi();
  if(v==='fuera') cargarFueraAddi();
}

// ── Facturas emitidas (salen de las guías; solo el admin puede leerlas) ──
let _addiFacturas=[];
async function cargarFacturasAddi(){
  const box=g('addi-vista-facturas'); if(!box) return;
  box.innerHTML='<div style="color:var(--gray);font-size:13px">Cargando facturas…</div>';
  let gs; try{ gs=await fdb.collection('guias').get(); }catch(e){ box.innerHTML='<div style="color:#c53030;font-size:13px">No se pudieron leer las facturas (¿sesión de administrador?).</div>'; return; }
  _addiFacturas=[]; gs.forEach(d=>{ const x=d.data(); if(x.facturaNumero) _addiFacturas.push(Object.assign({_id:d.id},x)); });
  _addiFacturas.sort((a,b)=>String(b.facturaFecha||'').localeCompare(String(a.facturaFecha||'')));
  box.innerHTML=`<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <input id="fa-buscar" placeholder="🔍 Número de factura, cliente o pedido" oninput="pintarFacturasAddi()" style="flex:1;min-width:200px;padding:9px 12px;border:1px solid var(--border);border-radius:30px;font-size:13px">
      <select id="fa-mes" onchange="pintarFacturasAddi()" style="padding:9px;border:1px solid var(--border);border-radius:10px;font-size:13px"><option value="">Todas las fechas</option>${[...new Set(_addiFacturas.map(f=>String(f.facturaFecha||'').slice(0,7)).filter(Boolean))].map(m=>`<option value="${escHtml(m)}">${escHtml(new Date(m+'-15').toLocaleDateString('es-CO',{month:'long',year:'numeric'}))}</option>`).join('')}</select>
      <button class="a-btn-outline" onclick="cargarFacturasAddi()">🔄 Actualizar</button>
    </div><div id="fa-resumen" style="font-size:12.5px;color:var(--gray);margin-bottom:10px"></div><div id="fa-lista"></div>`;
  pintarFacturasAddi();
}
function pintarFacturasAddi(){
  const q=String((g('fa-buscar')||{}).value||'').toLowerCase().trim(), mes=(g('fa-mes')||{}).value||'';
  const lista=_addiFacturas.filter(f=>(!mes||String(f.facturaFecha||'').startsWith(mes))&&(!q||[f.facturaNumero,f.facturaCliente,f.cliente,f._id].join(' ').toLowerCase().includes(q)));
  const suma=lista.reduce((t,f)=>t+(Number(f.facturaTotal)||0),0);
  g('fa-resumen').innerHTML=`${lista.length} factura(s)${suma?' · Total facturado: <b style="color:#1a1a1a">'+addiPesos(suma)+'</b>':''}`;
  const btn='font-size:11.5px;padding:5px 10px';
  g('fa-lista').innerHTML=lista.length?lista.map(f=>`<div style="border:1px solid var(--border);border-radius:12px;padding:11px 14px;margin-bottom:8px;background:#fff;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div style="flex:1;min-width:220px"><b style="font-size:13.5px">🧾 ${escHtml(f.facturaNumero)}</b> ${f.vtexFacturado?'<span style="font-size:11px;color:#276749;margin-left:4px">✅ en VTEX</span>':''}
        <div style="font-size:12px;color:var(--gray)">${escHtml(f.facturaCliente||f.cliente||'Cliente')} · Pedido ${escHtml(f._id)}${f.facturaFecha?' · '+escHtml(new Date(f.facturaFecha).toLocaleDateString('es-CO')):''}${f.guia?' · '+escHtml(addiNombreTransportadora(f.transportadora))+' #'+escHtml(f.guia):''}</div></div>
      ${f.facturaTotal?`<b style="font-size:13.5px">${addiPesos(f.facturaTotal)}</b>`:''}
      <span style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="a-btn-outline" style="${btn}" data-t="${escHtml(f.facturaNumero)}" onclick="addiCopiar(this.dataset.t,this)">📋 Número</button>
        ${f.facturaCorto?`<button class="a-btn-outline" style="${btn}" data-t="${escHtml(f.facturaCorto)}" onclick="addiCopiar(this.dataset.t,this)">🔗 Copiar link</button>
        <a class="a-btn-outline" style="${btn};text-decoration:none" href="${escHtml(f.facturaCorto)}" target="_blank" rel="noopener">👁️ Ver</a>`:'<span style="font-size:11.5px;color:#c53030">Sin link</span>'}
      </span></div>`).join(''):'<div style="color:var(--gray);font-size:13px;padding:10px 0">No hay facturas con ese filtro.</div>';
}

// ── Pagos de Addi: Addi paga mes vencido. Por cada venta: neto = total − comisión, fecha esperada = pedido + N días ──
let _pagosCfg={comision:23,dias:30,desde:'2026-11-01'}, _pagosMarcas={}, _pagosPedidos=[];
async function cargarPagosAddi(){
  const box=g('addi-vista-pagos'); if(!box) return;
  box.innerHTML='<div style="color:var(--gray);font-size:13px">Trayendo las ventas de VTEX…</div>';
  const [cfg,pm]=await Promise.all([
    fdb.collection('config').doc('facturacion').get().catch(()=>null),
    fdb.collection('pagosAddi').get().catch(()=>null)]);
  if(cfg&&cfg.exists&&cfg.data().pagosAddi){ const c=cfg.data().pagosAddi; _pagosCfg={comision:Number(c.comision)>=0?Number(c.comision):23,dias:Number(c.dias)>0?Number(c.dias):30,desde:/^\d{4}-\d{2}-\d{2}$/.test(c.desde||'')?c.desde:'2026-11-01'}; }
  // Todas las ventas desde la fecha de inicio (1 de noviembre) hasta hoy, sin límite de días
  const r=await addiLlamar('addi_pedidos',{dias:120,desde:_pagosCfg.desde});
  if(!g('addi-vista-pagos')) return;
  _pagosMarcas={}; if(pm) pm.forEach(d=>{ _pagosMarcas[d.id]=d.data(); });
  if(!r.ok){ box.innerHTML=`<div style="color:#c53030;font-size:13px">${escHtml(r.mensaje||'No se pudieron traer los pedidos')}</div>`; return; }
  const inicio=new Date(_pagosCfg.desde+'T00:00:00');
  _pagosPedidos=(r.pedidos||[]).filter(p=>ADDI_CONFIRMADOS.includes(p.estado)&&!addiCancelado(p.estado)&&(!p.fecha||new Date(p.fecha)>=inicio));
  box.innerHTML=`<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <select id="pa-ver" onchange="pintarPagosAddi()" style="padding:9px;border:1px solid var(--border);border-radius:10px;font-size:13px"><option value="pend" selected>⏳ Por cobrar</option><option value="venc">🔴 Vencidos</option><option value="pag">✅ Pagados</option><option value="todos">Todos</option></select>
      <input id="pa-buscar" placeholder="🔍 Cliente o pedido" oninput="pintarPagosAddi()" style="flex:1;min-width:180px;padding:9px 12px;border:1px solid var(--border);border-radius:30px;font-size:13px">
      <span style="font-size:12.5px;display:flex;gap:6px;align-items:center">Comisión <input id="pa-com" type="number" min="0" max="100" step="0.1" value="${_pagosCfg.comision}" style="width:64px;padding:7px;border:1px solid var(--border);border-radius:8px">%
        · paga a <input id="pa-dias" type="number" min="1" max="120" value="${_pagosCfg.dias}" style="width:58px;padding:7px;border:1px solid var(--border);border-radius:8px"> días
        · desde <input id="pa-desde" type="date" value="${escHtml(_pagosCfg.desde)}" style="padding:6px;border:1px solid var(--border);border-radius:8px">
        <button class="a-btn-outline" style="font-size:11.5px;padding:6px 10px" onclick="addiGuardarCfgPagos()">Guardar</button></span>
      <button class="a-btn-outline" onclick="cargarPagosAddi()">🔄 Actualizar</button>
    </div><div id="pa-resumen" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px"></div><div id="pa-lista"></div>`;
  pintarPagosAddi();
}
function addiCalcPago(p){
  const total=Number(p.total)||0, neto=Math.round(total*(1-_pagosCfg.comision/100));
  const vence=new Date(p.fecha); vence.setDate(vence.getDate()+_pagosCfg.dias); vence.setHours(23,59,59,0);
  const hoy=new Date(); const dias=Math.ceil((vence-hoy)/864e5);
  const m=_pagosMarcas[p.id]; const pagado=!!(m&&m.pagado);
  return {total,neto,comision:total-neto,vence,dias,pagado,fechaPago:m&&m.fechaPago};
}
function pintarPagosAddi(){
  const ver=(g('pa-ver')||{}).value||'pend', q=String((g('pa-buscar')||{}).value||'').toLowerCase().trim();
  const filas=_pagosPedidos.map(p=>Object.assign({p},addiCalcPago(p)));
  const pend=filas.filter(f=>!f.pagado), venc=pend.filter(f=>f.dias<0), prox=pend.filter(f=>f.dias>=0&&f.dias<=7);
  const mesAct=new Date().toISOString().slice(0,7), pagMes=filas.filter(f=>f.pagado&&String(f.fechaPago||'').startsWith(mesAct));
  const suma=a=>addiPesos(a.reduce((t,f)=>t+f.neto,0));
  const card=(t,v,n,c)=>`<div style="background:#fff;border:1px solid var(--border);border-radius:12px;padding:11px 13px"><div style="font-size:11.5px;color:var(--gray)">${t}</div><div style="font-size:18px;font-weight:800;color:${c}">${v}</div><div style="font-size:11px;color:var(--gray)">${n} venta(s)</div></div>`;
  g('pa-resumen').innerHTML=card('Por cobrar (neto)',suma(pend),pend.length,'#1a1a1a')+card('🔴 Vencido',suma(venc),venc.length,'#c53030')+card('Vence en 7 días',suma(prox),prox.length,'#b7791f')+card('✅ Pagado este mes',suma(pagMes),pagMes.length,'#276749');
  let lista=filas.filter(f=>ver==='todos'||(ver==='pend'&&!f.pagado)||(ver==='venc'&&!f.pagado&&f.dias<0)||(ver==='pag'&&f.pagado));
  if(q) lista=lista.filter(f=>(f.p.id+' '+f.p.cliente+' '+(f.p.productos||[]).map(x=>x.n).join(' ')).toLowerCase().includes(q));
  lista.sort((a,b)=>a.vence-b.vence);
  g('pa-lista').innerHTML=lista.length?lista.map(f=>{
    const estado=f.pagado?`<span style="color:#276749;font-weight:700">✅ Pagado${f.fechaPago?' el '+escHtml(new Date(f.fechaPago).toLocaleDateString('es-CO')):''}</span>`
      :f.dias<0?`<span style="color:#c53030;font-weight:700">🔴 Vencido hace ${-f.dias} día(s)</span>`
      :f.dias===0?`<span style="color:#b7791f;font-weight:700">⚠️ Vence hoy</span>`:`<span style="color:var(--gray)">Faltan ${f.dias} día(s)</span>`;
    return `<div style="border:1px solid var(--border);border-radius:12px;padding:10px 14px;margin-bottom:8px;background:${f.pagado?'#f6fbf7':'#fff'};display:flex;gap:12px;flex-wrap:wrap;align-items:center">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer" title="Marcar como pagado por Addi"><input type="checkbox" ${f.pagado?'checked':''} data-id="${escHtml(f.p.id)}" onchange="addiMarcarPago(this.dataset.id,this.checked)" style="width:18px;height:18px;accent-color:#276749"></label>
      <div style="flex:1;min-width:200px"><b style="font-size:13px">${escHtml(f.p.cliente||'Cliente')}</b> <span style="font-size:11.5px;color:var(--gray)">· ${escHtml(f.p.id)}</span>
        ${(f.p.productos||[]).length?`<div style="display:flex;flex-direction:column;gap:5px;margin:6px 0">${f.p.productos.map(x=>`<div style="display:flex;align-items:center;gap:8px">${/^https:\/\//.test(x.img||'')?`<img src="${escHtml(x.img)}" alt="" loading="lazy" style="width:38px;height:38px;object-fit:cover;border-radius:7px;border:1px solid var(--border);background:#faf8f6;flex-shrink:0">`:'<span style="width:38px;height:38px;border-radius:7px;background:#faf8f6;display:flex;align-items:center;justify-content:center;flex-shrink:0">📦</span>'}<span style="font-size:12px;line-height:1.3"><b>${escHtml(String(Number(x.q)||1))} ×</b> ${escHtml(x.n||'')}</span></div>`).join('')}</div>`:''}
        <div style="font-size:11.5px;color:var(--gray)">Venta: ${escHtml(new Date(f.p.fecha).toLocaleDateString('es-CO'))} · Pago esperado: <b style="color:#1a1a1a">${escHtml(f.vence.toLocaleDateString('es-CO'))}</b> · ${estado}</div></div>
      <div style="text-align:right;font-size:11.5px;color:var(--gray)">Total ${addiPesos(f.total)} · −${_pagosCfg.comision}% ${addiPesos(f.comision)}<div style="font-size:15px;font-weight:800;color:#1a1a1a">${addiPesos(f.neto)}</div></div>
    </div>`;}).join(''):'<div style="color:var(--gray);font-size:13px;padding:10px 0">Nada en este filtro 🎉</div>';
}
async function addiMarcarPago(id,pagado){
  const p=_pagosPedidos.find(x=>x.id===id); if(!p) return;
  const c=addiCalcPago(p);
  const dato=pagado?{pagado:true,fechaPago:new Date().toISOString(),total:c.total,neto:c.neto,comision:_pagosCfg.comision}:{pagado:false,fechaPago:null};
  try{ await fdb.collection('pagosAddi').doc(id).set(dato,{merge:true}); _pagosMarcas[id]=Object.assign({},_pagosMarcas[id],dato); showToast(pagado?'Marcado como pagado ✓':'Quitado de pagados','success'); }
  catch(e){ showToast('No se pudo guardar (revisa que publicaste las reglas nuevas de Firebase)','error'); }
  pintarPagosAddi();
}
async function addiGuardarCfgPagos(){
  const com=Number(g('pa-com').value), dias=Number(g('pa-dias').value), desde=String(g('pa-desde').value||'');
  if(!(com>=0&&com<=100)||!(dias>=1&&dias<=120)||!/^\d{4}-\d{2}-\d{2}$/.test(desde)){ showToast('Revisa la comisión (0-100), los días (1-120) y la fecha de inicio','error'); return; }
  const cambioFecha=desde!==_pagosCfg.desde;
  _pagosCfg={comision:com,dias,desde};
  try{ await fdb.collection('config').doc('facturacion').set({pagosAddi:_pagosCfg},{merge:true}); showToast('Guardado ✓','success'); }catch(e){ showToast('No se pudo guardar','error'); }
  if(cambioFecha) cargarPagosAddi(); else pintarPagosAddi();
}
// ══ CONFIRMAR ENTREGA EN VTEX ══
async function addiConfirmarEntrega(id){
  const gu=_addiGuias[id]; if(!gu||!gu.vtexFacturado){ showToast('Primero factura el pedido','error'); return; }
  if(!confirm('¿Confirmar en VTEX que el pedido '+id+' YA FUE ENTREGADO al cliente?\n\nEl pedido quedará como "Entregado" en VTEX / Addi.')) return;
  showToast('Confirmando entrega en VTEX…','success');
  const r=await addiLlamar('addi_entregado',{pedidoId:id,numero:gu.vtexFacturado.numero||gu.facturaNumero});
  if(!r.ok){ addiModalSimple('📦 Confirmar entrega',`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:10px 12px;font-size:13px">❌ ${escHtml(r.mensaje||'VTEX no aceptó la entrega')}</div>`,460); return; }
  const info={fecha:new Date().toISOString()}; gu.entregado=info;
  try{ await fdb.collection('guias').doc(id).set({entregado:info},{merge:true}); }catch(e){}
  showToast('Entrega confirmada en VTEX ✓','success'); pintarPedidosAddi();
}

// ══ GUÍA DE ENVÍO ARTEMISA (entrega propia) — rótulo 10×15 cm con QR a tu WhatsApp ══
let _qrLib=null;
function cargarQR(){
  if(window.qrcode) return Promise.resolve();
  if(_qrLib) return _qrLib;
  _qrLib=new Promise((ok,mal)=>{ const sc=document.createElement('script'); sc.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.5.2/qrcode.min.js';
    sc.onload=()=>ok(); sc.onerror=()=>{ _qrLib=null; mal(new Error('qr')); }; document.head.appendChild(sc); });
  return _qrLib;
}
function pdfQR(doc,texto,x,y,tam){
  const q=qrcode(0,'M'); q.addData(texto); q.make();
  const n=q.getModuleCount(), c=tam/n;
  doc.setFillColor(255,255,255); doc.rect(x-1.5,y-1.5,tam+3,tam+3,'F');
  doc.setFillColor(0,0,0);
  for(let r=0;r<n;r++) for(let k=0;k<n;k++) if(q.isDark(r,k)) doc.rect(x+k*c,y+r*c,c+0.02,c+0.02,'F');
}
async function addiGuiaArtemisa(id){
  const gu=_addiGuias[id]; if(!gu) return;
  showToast('Armando la guía de envío…','success');
  try{ await Promise.all([cargarJsPDF(),cargarQR()]); }catch(e){ showToast('No se pudo cargar el generador de PDF. Revisa tu conexión.','error'); return; }
  const r=gu.manual&&gu.pedido?{ok:true,pedido:gu.pedido}:await addiLlamar('addi_pedido',{pedidoId:id}); // pedido por fuera: los datos ya están guardados
  if(!r.ok){ showToast(r.mensaje||'No se pudo leer el pedido','error'); return; }
  const p=r.pedido, d=p.direccion, neg=await facturaNegocio();
  const tel=String(neg.telefono||'').replace(/\D/g,'').replace(/^57(?=3\d{9}$)/,'')||'3107809662';
  const wa='https://wa.me/57'+tel+'?text='+encodeURIComponent('Hola Artemisa 👋 Tengo una pregunta sobre mi pedido '+id);
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:'mm',format:[100,150]});
  const R=[214,48,127], txt=(t,x,y,o)=>doc.text(String(t||''),x,y,o||{});
  const caja=(x,y,w,h)=>{ doc.setDrawColor(30,30,30); doc.setLineWidth(.4); doc.rect(x,y,w,h); };
  const parrafo=(t,x,y,w,tam,neg_)=>{ doc.setFont('helvetica',neg_?'bold':'normal'); doc.setFontSize(tam); const l=doc.splitTextToSize(String(t||''),w); doc.text(l,x,y); return y+l.length*tam*0.42; };
  // Encabezado
  doc.setFillColor(...R); doc.rect(0,0,100,17,'F'); doc.setTextColor(255,255,255);
  doc.setFont('helvetica','bold'); doc.setFontSize(17); txt(neg.nombre||'ARTEMISA',5,9);
  doc.setFontSize(7.5); doc.setFont('helvetica','normal'); txt('ENVÍO ARTEMISA · ENTREGA PROPIA',5,14);
  doc.setFont('helvetica','bold'); doc.setFontSize(8); txt(new Date().toLocaleDateString('es-CO'),95,9,{align:'right'});
  doc.setFont('helvetica','normal'); doc.setFontSize(6.5); txt('Tel. '+tel,95,14,{align:'right'});
  doc.setTextColor(20,20,20);
  // Número de guía / pedido
  caja(4,20,92,14);
  doc.setFont('helvetica','normal'); doc.setFontSize(6.5); txt('GUÍA / PEDIDO',7,24);
  doc.setFont('helvetica','bold'); doc.setFontSize(13); txt(id,7,31);
  doc.setFontSize(7); doc.setFont('helvetica','normal'); txt((p.items||[]).reduce((t,i)=>t+(Number(i.cantidad)||1),0)+' unidad(es) · 1 paquete',93,31,{align:'right'});
  // Destinatario (lo más grande, como en las guías de transportadora)
  caja(4,37,92,52);
  doc.setFillColor(20,20,20); doc.rect(4,37,92,6,'F'); doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(8); txt('DESTINATARIO',7,41.2); doc.setTextColor(20,20,20);
  let y=parrafo((p.cliente.nombre||d.receptor||'').toUpperCase(),7,49,86,12,true);
  y=parrafo('Cel. '+(p.cliente.telefono||'—'),7,y+1,86,10,true);
  y=parrafo(d.calle||'',7,y+2,86,10.5,true);
  y=parrafo([d.complemento,d.barrio].filter(Boolean).join(' · '),7,y+0.5,86,9,false);
  y=parrafo([facturaTitulo(p.ciudadVtex||d.ciudad),facturaTitulo(p.departamentoVtex||d.departamento)].filter(Boolean).join(', ').toUpperCase(),7,y+1,86,10.5,true);
  if(d.referencia) parrafo('Ref: '+d.referencia,7,Math.min(y+1.5,84),86,7.5,false);
  // Remitente
  caja(4,92,56,22);
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); txt('REMITENTE',7,96);
  parrafo((neg.nombre||'ARTEMISA')+' Beauty',7,100.5,51,8.5,true);
  parrafo((neg.direccion||'Calle 68 B Sur # 77 N 57')+', '+(neg.ciudad||'Bogotá'),7,104.5,51,7,false);
  parrafo('NIT '+(neg.nit||'')+' · Cel. '+tel,7,111,51,6.5,false);
  // QR a WhatsApp
  caja(62,92,34,34);
  pdfQR(doc,wa,65,94.5,28);
  doc.setFont('helvetica','bold'); doc.setFontSize(5.8); txt('¿Dudas? Escanea y escríbenos',79,125,{align:'center'});
  // Contenido
  caja(4,116,56,10);
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); txt('CONTENIDO',7,120);
  doc.setFont('helvetica','normal'); doc.setFontSize(7); txt('Productos de belleza · Pagado (Addi)',7,124);
  // Recibido
  caja(4,129,92,17);
  doc.setFont('helvetica','bold'); doc.setFontSize(6.5); txt('RECIBIDO POR (nombre y firma)',7,133);
  doc.setDrawColor(150,150,150); doc.setLineWidth(.2); doc.line(7,141,60,141); doc.line(64,141,93,141);
  doc.setFont('helvetica','normal'); doc.setFontSize(6); txt('Firma',7,144); txt('Fecha',64,144);
  const blob=doc.output('blob'), url=URL.createObjectURL(blob), nombre='Guia_Artemisa_'+id+'.pdf';
  try{ addiGuiaTelegram(id,doc.output('datauristring').split(',')[1]); }catch(e){}
  addiModalSimple('🏷️ Guía de envío Artemisa',`
    <iframe src="${url}" style="width:100%;height:62vh;border:1px solid var(--border);border-radius:10px"></iframe>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap">
      <a class="a-btn-outline" href="${url}" download="${escHtml(nombre)}" style="text-decoration:none">⬇️ Descargar</a>
      <a class="a-btn" href="${url}" target="_blank" rel="noopener" style="text-decoration:none;background:#1a1a1a">🖨️ Abrir para imprimir</a>
    </div>`,560);
}

function addiCopiar(txt,btn){
  const ok=()=>{ if(btn){ const t=btn.textContent; btn.textContent='✓ Copiado'; setTimeout(()=>{ btn.textContent=t; },1500); } };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok).catch(()=>{ prompt('Copia esto:',txt); });
  else prompt('Copia esto:',txt);
}
function addiMostrarFactura(numero,link,blobUrl,nombreArchivo,f){
  const tel=String(f.telefono||'').replace(/\D/g,'');
  const msg='Hola '+facturaTitulo(String(f.cliente||'').split(' ')[0])+', te compartimos la factura '+numero+' de tu compra en Artemisa.'+(link?' Puedes verla aquí: '+link:'')+(f.guia?' Tu envío va por '+f.guia.replace('/ #',' con guía #')+'.':'');
  const caja='display:flex;gap:8px;align-items:center;border:1px solid var(--border);border-radius:10px;padding:8px 10px;margin-top:6px';
  addiModalSimple('🧾 Factura '+escHtml(numero),`
    <div style="font-size:12px;color:var(--gray)">Número de factura</div>
    <div style="${caja}"><b style="flex:1;font-size:16px;letter-spacing:.5px">${escHtml(numero)}</b><button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-t="${escHtml(numero)}" onclick="addiCopiar(this.dataset.t,this)">📋 Copiar</button></div>
    <div style="font-size:12px;color:var(--gray);margin-top:14px">Link público para compartir</div>
    ${link?`<div style="${caja}"><input readonly value="${escHtml(link)}" onclick="this.select()" style="flex:1;border:none;font-size:11.5px;min-width:0;outline:none;background:transparent"><button class="a-btn-outline" style="font-size:11.5px;padding:5px 10px" data-t="${escHtml(link)}" onclick="addiCopiar(this.dataset.t,this)">📋 Copiar</button></div>
      <div style="font-size:11px;color:var(--gray);margin-top:4px">Cualquier persona con este link puede ver la factura (no aparece en ningún buscador).</div>`
      :'<div style="font-size:12.5px;color:#c53030;margin-top:6px">No se pudo subir la factura para el link. Revisa tu conexión e inténtalo de nuevo; mientras tanto puedes descargarla.</div>'}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
      ${link&&tel?`<a href="https://wa.me/57${escHtml(tel)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" class="a-btn" style="background:#25d366;text-decoration:none">💬 Enviar por WhatsApp al cliente</a>`:''}
      ${link?`<a href="${escHtml(link)}" target="_blank" rel="noopener" class="a-btn-outline" style="text-decoration:none">👁️ Ver</a>`:''}
      <a href="${blobUrl}" download="${escHtml(nombreArchivo)}" class="a-btn-outline" style="text-decoration:none">⬇️ Descargar PDF</a>
    </div>`,520);
}
function facturaPDF(neg,f){
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:'mm',format:'a4'});
  const ROSA=[214,48,127], GRIS=[60,60,60], CLARO=[253,236,243], M=18, W=210-2*M;
  const pesos=n=>'$ '+Math.round(n).toLocaleString('es-CO');
  // Encabezado
  doc.setFont('helvetica','bold'); doc.setTextColor(...ROSA); doc.setFontSize(26); doc.text(neg.nombre||'ARTEMISA',M,32);
  doc.setFontSize(9.5); doc.setTextColor(...GRIS); doc.text(neg.lema||'',M,40);
  let y=45; doc.setFontSize(9);
  [['NIT: ',neg.nit],['Teléfono: ',neg.telefono],['Correo: ',neg.correo]].forEach(([k,v])=>{ if(!v) return; doc.setFont('helvetica','bold'); doc.text(k.trim(),M,y); const wk=doc.getTextWidth(k.trim()); doc.setFont('helvetica','normal'); doc.text(String(v),M+wk+1.6,y); y+=5; });
  if(neg.ciudad){ doc.text(neg.ciudad,M,y); y+=5; }
  doc.setFont('helvetica','bold'); doc.setFontSize(20); doc.setTextColor(40,40,40); doc.text('FACTURA',210-M,30,{align:'right'});
  doc.setFontSize(9); doc.setTextColor(...GRIS);
  const der=(k,v,yy)=>{ doc.setFont('helvetica','normal'); const wv=doc.getTextWidth(v); doc.text(v,210-M,yy,{align:'right'}); doc.setFont('helvetica','bold'); doc.text(k,210-M-wv-1,yy,{align:'right'}); };
  der('N°:',f.numero,37); der('Fecha:',f.fecha,42);
  y=Math.max(y,62); doc.setDrawColor(...ROSA); doc.setLineWidth(0.6); doc.line(M,y,210-M,y);
  const barra=(titulo,yy)=>{ doc.setFillColor(...CLARO); doc.rect(M,yy,W,8,'F'); doc.setFillColor(...ROSA); doc.rect(M,yy,1.2,8,'F'); doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(...ROSA); doc.text(titulo,M+5,yy+5.5); };
  y+=7; barra('INFORMACIÓN DEL CLIENTE Y ENVÍO',y); y+=14;
  doc.setFontSize(9); doc.setTextColor(...GRIS);
  const col2=M+W*0.6;
  const campo=(k,v,x,yy,ancho)=>{ doc.setFont('helvetica','bold'); doc.text(k.trim(),x,yy); const off=doc.getTextWidth(k.trim())+1.6; doc.setFont('helvetica','normal');
    const lineas=doc.splitTextToSize(String(v||''),ancho-off); doc.text(lineas[0]||'',x+off,yy); for(let i=1;i<lineas.length;i++) doc.text(lineas[i],x,yy+i*4.6); return lineas.length; };
  let yi=y; yi+=5*campo('Cliente: ',f.cliente,M,yi,W*0.56);
  if(f.documento) yi+=5*campo('CC / NIT: ',f.documento,M,yi,W*0.56);
  yi+=5*campo('Teléfono: ',f.telefono,M,yi,W*0.56);
  yi+=4.6*campo('Dirección: ',f.direccion,M,yi,W*0.56)+0.4;
  doc.setFont('helvetica','bold'); doc.text('Método de Pago:',col2,y); doc.setFont('helvetica','normal'); doc.text(f.metodo,col2,y+5);
  doc.setFont('helvetica','bold'); doc.text('Envío / Guía:',col2,y+15); doc.setFont('helvetica','normal'); doc.text(doc.splitTextToSize(f.guia,W*0.4),col2,y+20);
  y=Math.max(yi,y+26)+3; barra('DETALLE DEL PEDIDO',y); y+=12;
  // Tabla
  const cx={desc:M+3,cant:M+W*0.66,unit:M+W*0.85,total:210-M-3};
  doc.setFillColor(...ROSA); doc.rect(M,y,W,9,'F'); doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(9);
  doc.text('DESCRIPCIÓN',cx.desc,y+6); doc.text('CANT.',cx.cant,y+6,{align:'center'}); doc.text('VALOR UNIT.',cx.unit,y+6,{align:'right'}); doc.text('TOTAL',cx.total,y+6,{align:'right'});
  y+=9; doc.setFont('helvetica','normal'); doc.setTextColor(...GRIS);
  let sub=0;
  f.items.forEach(it=>{ const tot=it.unit*it.cant; sub+=tot; const l=doc.splitTextToSize(it.desc,W*0.56); const h=Math.max(10,l.length*4.6+5);
    doc.text(l,cx.desc,y+6.5); doc.text(String(it.cant),cx.cant,y+6.5,{align:'center'}); doc.text(pesos(it.unit),cx.unit,y+6.5,{align:'right'}); doc.text(pesos(tot),cx.total,y+6.5,{align:'right'});
    y+=h; doc.setDrawColor(235,235,235); doc.setLineWidth(0.2); doc.line(M,y,210-M,y); });
  // Totales
  y+=8; const xl=M+W*0.58, xr=210-M-3;
  const fila=(k,v)=>{ doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(...GRIS); doc.text(k,xl+W*0.2,y,{align:'right'}); doc.text(v,xr,y,{align:'right'}); y+=3; doc.setDrawColor(235,235,235); doc.line(xl,y,210-M,y); y+=6; };
  fila('Subtotal:',pesos(sub)); if(f.descuento) fila('Descuento:','- '+pesos(f.descuento)); fila('Envío:',pesos(f.envio));
  y-=3; doc.setDrawColor(...ROSA); doc.setLineWidth(0.6); doc.line(xl,y-3,210-M,y-3);
  doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(...ROSA); doc.text('TOTAL:',xl+W*0.2,y+3,{align:'right'}); doc.text(pesos(sub-f.descuento+f.envio),xr,y+3,{align:'right'});
  // Pie
  y+=18; doc.setDrawColor(235,235,235); doc.setLineWidth(0.2); doc.line(M,y,210-M,y); y+=6;
  doc.setFontSize(8); doc.setTextColor(120,120,120); doc.setFont('helvetica','normal');
  doc.text('¡Gracias por elegir a '+facturaTitulo(neg.nombre||'Artemisa')+'!',105,y,{align:'center'});
  if(neg.whatsapp) doc.text('Garantía y soporte directo a nuestra línea de WhatsApp '+neg.whatsapp+'.',105,y+4,{align:'center'});
  return doc;
}

// ── Rastreo, cancelar y asegurar ──
async function addiRastrear(id){
  const gu=_addiGuias[id]; const box=g('rastreo-'+id); if(!gu||!box) return;
  box.innerHTML='<div style="font-size:12px;color:var(--gray);margin-top:6px">Consultando el rastreo…</div>';
  const r=await addiLlamar('sky_rastrear',{envioId:gu.envioId,guia:gu.guia});
  if(!r.ok){ box.innerHTML=`<div style="font-size:12px;color:#c53030;margin-top:6px">${escHtml(r.mensaje||'Sin información')}</div>`; return; }
  gu.estadoEnvio=r.estadoEs; fdb.collection('guias').doc(id).set({estadoEnvio:r.estadoEs},{merge:true}).catch(()=>{});
  box.innerHTML=`<div style="font-size:12.5px;margin-top:8px;border-left:3px solid #276749;padding-left:10px"><b>📍 ${escHtml(r.estadoEs||'Sin estado')}</b>
    ${(r.eventos||[]).map(e=>`<div style="font-size:11.5px;color:var(--gray);margin-top:3px">${e.fecha?escHtml(new Date(e.fecha).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short'}))+' · ':''}<b>${escHtml(e.estado)}</b>${e.detalle?' · '+escHtml(e.detalle):''}</div>`).join('')}</div>`;
  const html=box.innerHTML; pintarPedidosAddi(); const nb=g('rastreo-'+id); if(nb) nb.innerHTML=html;
}
async function addiCancelarGuia(id){
  const gu=_addiGuias[id]; if(!gu||!gu.envioId) return;
  if(!confirm('¿Cancelar la guía '+(gu.guia||'')+' de '+(gu.transportadora||'')+'? Si el paquete ya fue recogido no se puede cancelar.')) return;
  showToast('Cancelando en Skydropx…','success');
  const r=await addiLlamar('sky_cancelar',{envioId:gu.envioId});
  if(!r.ok){ addiModalSimple('❌ No se pudo cancelar',`<div style="font-size:13px;line-height:1.5">${escHtml(r.mensaje||'Error desconocido')}</div><button class="a-btn-outline" style="margin-top:12px" data-t="${escHtml(r.mensaje||'')}" onclick="addiCopiar(this.dataset.t,this)">📋 Copiar el error</button>`); return; }
  gu.cancelada=true; gu.fechaCancelacion=new Date().toISOString();
  try{ await fdb.collection('guias').doc(id).set({cancelada:true,fechaCancelacion:gu.fechaCancelacion},{merge:true}); }catch(e){}
  showToast(r.mensaje||'Guía cancelada ✓','success'); pintarPedidosAddi(); addiCargarSaldo();
}
async function addiProteger(id){
  const gu=_addiGuias[id]; if(!gu||!gu.envioId) return;
  const ped=_addiPedidos.find(p=>p.id===id);
  const v=prompt('¿Por cuánto quieres asegurar el envío? (valor en pesos)',String(Math.round((ped&&ped.total)||0)));
  if(v===null) return; const monto=Number(String(v).replace(/\D/g,''));
  if(!(monto>0)){ showToast('Escribe un valor válido','error'); return; }
  showToast('Asegurando…','success');
  const r=await addiLlamar('sky_proteger',{envioId:gu.envioId,valor:monto});
  if(!r.ok){ addiModalSimple('🛡️ No se pudo asegurar',`<div style="font-size:13px;line-height:1.5">${escHtml(r.mensaje||'Error desconocido')}</div><button class="a-btn-outline" style="margin-top:12px" data-t="${escHtml(r.mensaje||'')}" onclick="addiCopiar(this.dataset.t,this)">📋 Copiar el error</button>`); return; }
  gu.protegido=true; gu.valorAsegurado=monto;
  try{ await fdb.collection('guias').doc(id).set({protegido:true,valorAsegurado:monto},{merge:true}); }catch(e){}
  showToast(r.mensaje||'Envío asegurado ✓','success'); pintarPedidosAddi(); addiCargarSaldo();
}

// Busca un pedido por número aunque la lista de VTEX aún no lo muestre
async function addiBuscarPedido(){
  const id=(g('addi-buscar').value||'').trim(); if(!id) return;
  showToast('Buscando '+id+' en VTEX…','success');
  const r=await addiLlamar('addi_pedido',{pedidoId:id});
  if(!r.ok){ showToast(r.mensaje||'No se encontró ese pedido','error'); return; }
  const p=r.pedido;
  _addiPedidos=_addiPedidos.filter(x=>x.id!==p.id);
  _addiPedidos.unshift({id:p.id,fecha:p.fecha,estado:p.estado,estadoTexto:p.estadoTexto,cliente:p.cliente.nombre||p.direccion.receptor,total:p.total,items:p.items.reduce((s,i)=>s+(Number(i.cantidad)||1),0)});
  pintarPedidosAddi();
}
async function addiProbar(){
  showToast('Probando Skydropx…','success');
  const r=await addiLlamar('sky_probar'); showToast(r.mensaje||(r.ok?'Conectado ✓':'No se pudo conectar'),r.ok?'success':'error');
}
// Departamentos de VTEX vienen en mayúsculas o como "Bogotá, D.C.": se dejan como los usa Skydropx
function addiNormDireccion(d){
  const t=s=>String(s||'').toLowerCase().replace(/(^|\s|-)(\S)/g,(m,a,b)=>a+b.toUpperCase());
  let dep=t(d.departamento), ciu=t(d.ciudad);
  if(/bogot|distrito capital/i.test(dep+' '+ciu)){ dep='Cundinamarca'; if(/bogot/i.test(ciu)||!ciu) ciu='Bogotá'; }
  return {dep,ciu};
}
async function abrirCotizarAddi(id,manual){
  _addiPed=null; _addiTarifas=[]; _addiTarifaSel=null;
  let ov=g('addi-modal'); if(ov) ov.remove();
  ov=document.createElement('div'); ov.id='addi-modal';
  ov.style.cssText='position:fixed;inset:0;background:rgba(26,26,26,.45);backdrop-filter:blur(4px);z-index:820;display:flex;align-items:center;justify-content:center;padding:14px';
  ov.innerHTML=`<div style="background:#fff;border-radius:20px;width:100%;max-width:640px;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 80px -20px rgba(0,0,0,.45)">
    <div style="padding:18px 22px 12px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px">
      <b style="font-size:17px">🚚 Guía para el pedido <span style="color:var(--gray);font-weight:500">${escHtml(id)}</span></b>
      <button onclick="g('addi-modal').remove()" style="border:none;background:#f3efed;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:18px">×</button></div>
    <div id="am-cuerpo" style="overflow-y:auto;padding:8px 22px 16px;flex:1"><div style="color:var(--gray);font-size:13px;padding:14px 0">Leyendo el pedido en VTEX…</div></div>
    <div id="am-pie" style="padding:14px 22px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap"></div>
  </div>`;
  document.body.appendChild(ov);
  const r=manual?{ok:true,pedido:manual}:await addiLlamar('addi_pedido',{pedidoId:id}); // pedido por fuera: ya viene organizado por la IA
  if(!g('addi-modal')) return;
  if(!r.ok){ g('am-cuerpo').innerHTML=`<div style="color:#c53030;font-size:13px;padding:14px 0">${escHtml(r.mensaje||'No se pudo leer el pedido')}</div>`; return; }
  const p=r.pedido; _addiPed=p; const n=addiNormDireccion(p.direccion);
  const uds=p.items.reduce((s,i)=>s+(Number(i.cantidad)||1),0);
  const L=falaLbl, I=falaInput;
  g('am-cuerpo').innerHTML=`
    <div style="font-size:12px;color:var(--gray);margin:6px 0 4px">${escHtml(p.estadoTexto)} · ${addiPesos(p.total)}${p.envioCobrado?' (envío cobrado '+addiPesos(p.envioCobrado)+')':''}</div>
    <div style="border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:12.5px">${p.items.map(i=>`<div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0"><span>${escHtml(i.cantidad+' × '+i.nombre)}</span><span style="color:var(--gray)">${addiPesos(i.precio*i.cantidad)}</span></div>`).join('')}</div>
    ${p.observacion?`<div style="background:#fff8e1;border-radius:10px;padding:8px 10px;font-size:12.5px;margin-top:10px"><b>📝 Observación del cliente:</b> ${escHtml(p.observacion)}</div>`:''}
    <div style="${L};font-size:12.5px;color:#1a1a1a;margin-top:14px">Quién recibe</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      <div><label style="${L}">Nombre</label><input id="am-nombre" value="${escHtml(p.direccion.receptor||p.cliente.nombre)}" style="${I}"></div>
      <div><label style="${L}">Teléfono</label><input id="am-tel" inputmode="tel" value="${escHtml(p.cliente.telefono)}" style="${I}"></div>
    </div>
    <label style="${L}">Correo</label><input id="am-email" value="${escHtml(p.cliente.email)}" style="${I}">
    <label style="${L}">Dirección</label><input id="am-dir" value="${escHtml(p.direccion.calle)}" style="${I}">
    ${p.direccion.original?`<div style="font-size:11px;color:var(--gray);margin-top:3px">${p.direccion.ordenada?'✨ Ordenada automáticamente. ':''}Así venía en VTEX: ${escHtml(p.direccion.original)}</div>`:''}
    <div id="am-avisos"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      <div><label style="${L}">Apto / casa / complemento</label><input id="am-comp" value="${escHtml(p.direccion.complemento)}" style="${I}"></div>
      <div><label style="${L}">Barrio</label><input id="am-barrio" value="${escHtml(p.direccion.barrio)}" style="${I}"></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 12px">
      <div><label style="${L}">Ciudad</label><input id="am-ciudad" value="${escHtml(n.ciu)}" style="${I}"></div>
      <div><label style="${L}">Departamento</label><input id="am-dep" value="${escHtml(n.dep)}" style="${I}"></div>
      <div><label style="${L}">Código postal</label><input id="am-cp" inputmode="numeric" value="${escHtml(p.direccion.codigoPostal)}" style="${I}"></div>
    </div>
    <div style="font-size:11px;color:var(--gray);margin-top:3px">¿Sin código postal? Búscalo con la dirección en <a href="https://visor.codigopostal.gov.co/472/visor/" target="_blank" rel="noopener" style="color:var(--primary)">codigopostal.gov.co</a></div>
    <label style="${L}">Puntos de referencia <span style="font-weight:400;color:var(--gray)">(cerca a…, frente a…, vía…)</span></label><input id="am-ref" value="${escHtml(p.direccion.referencia)}" style="${I}">
    <div id="am-refprev" style="font-size:11px;margin-top:3px"></div>
    <div style="${L};font-size:12.5px;color:#1a1a1a;margin-top:14px">Paquete</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:11px;color:var(--gray)"><span>Largo (cm)</span><span>Ancho (cm)</span><span>Alto (cm)</span><span>Peso (kg)</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
      <input id="am-largo" type="number" min="1" value="20" title="Largo (cm)" placeholder="Largo" style="${I}">
      <input id="am-ancho" type="number" min="1" value="15" title="Ancho (cm)" placeholder="Ancho" style="${I}">
      <input id="am-alto" type="number" min="1" value="10" title="Alto (cm)" placeholder="Alto" style="${I}">
      <input id="am-peso" type="number" min="0.1" step="0.1" value="${Math.max(1,uds)}" title="Peso (kg)" placeholder="Peso" style="${I}">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      <div><label style="${L}">Valor declarado</label><input id="am-valor" type="number" min="0" value="${Math.round(p.valorProductos||p.total)}" style="${I}"></div>
      <div><label style="${L}">Contenido</label><input id="am-cont" value="Productos de belleza" style="${I}"></div>
    </div>
    <label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:12.5px;cursor:pointer;background:#f3f8f3;border-radius:10px;padding:10px 12px"><input type="checkbox" id="am-seguro" style="margin-top:2px;accent-color:#276749"> <span><b>🛡️ Asegurar el envío</b> por el valor declarado (Skydropx cobra un costo adicional).</span></label>
    <div id="am-tarifas" style="margin-top:14px"></div>`;
  document.querySelectorAll('#am-cuerpo input').forEach(i=>i.addEventListener('input',addiRevisarDireccion));
  _addiPed._ordenada=p.direccion.ordenada; addiRevisarDireccion();
  g('am-pie').innerHTML=`<button class="a-btn-outline" onclick="g('addi-modal').remove()">Cancelar</button><button class="a-btn" id="am-cotizar" onclick="addiCotizar()" style="background:#1a1a1a">💲 Cotizar</button>`;
}
function addiDatosDestino(){
  return { nombre:g('am-nombre').value.trim(), telefono:g('am-tel').value.trim(), email:g('am-email').value.trim(),
    direccion:g('am-dir').value.trim(), complemento:g('am-comp').value.trim(), barrio:g('am-barrio').value.trim(),
    ciudad:g('am-ciudad').value.trim(), departamento:g('am-dep').value.trim(), codigoPostal:g('am-cp').value.trim(), referencia:g('am-ref').value.trim() };
}
async function addiCotizar(){
  const b=g('am-cotizar'); const dest=addiDatosDestino();
  const paquete={largo:Number(g('am-largo').value),ancho:Number(g('am-ancho').value),alto:Number(g('am-alto').value),peso:Number(g('am-peso').value),valorDeclarado:Number(g('am-valor').value)};
  const f=[]; if(!dest.ciudad) f.push('ciudad'); if(!dest.departamento) f.push('departamento'); dest.codigoPostal=dest.codigoPostal.replace(/\s/g,''); if(!/^\d{4,8}$/.test(dest.codigoPostal)) f.push('código postal (solo números)');
  ['largo','ancho','alto','peso'].forEach(k=>{ if(!(paquete[k]>0)) f.push(k); });
  if(f.length){ showToast('Revisa: '+f.join(', '),'error'); return; }
  b.disabled=true; b.textContent='Cotizando…'; _addiTarifaSel=null;
  _addiCotId=''; g('am-tarifas').innerHTML='<div style="color:var(--gray);font-size:13px">Pidiendo precios a las transportadoras (hasta 40 segundos)…</div>';
  const r=await addiLlamar('sky_cotizar',{pedidoId:_addiPed.id,destino:dest,paquete});
  if(!g('addi-modal')) return;
  b.disabled=false; b.textContent='💲 Volver a cotizar';
  addiPintarTarifas(r);
}
let _addiCotId='';
// Muestra las tarifas + qué transportadoras no aparecieron y por qué (ej. Interrapidísimo sin cobertura o aún cotizando)
function addiPintarTarifas(r){
  _addiCotId=r.cotizacionId||_addiCotId;
  const extra=()=>{
    let h='';
    if((r.pendientes||[]).length) h+=`<div style="background:#eef4ff;color:#2b4c8c;border-radius:10px;padding:9px 12px;font-size:12.5px;margin-top:8px">⏳ Aún cotizando: <b>${r.pendientes.map(escHtml).join(', ')}</b>. Algunas transportadoras tardan más.
      <button class="a-btn-outline" style="font-size:11.5px;padding:4px 10px;margin-left:6px" onclick="addiRefrescarTarifas()">🔄 Actualizar precios</button></div>`;
    else if(_addiCotId&&!r.completa) h+=`<div style="font-size:12px;color:var(--gray);margin-top:8px">Skydropx sigue cotizando. <a href="#" onclick="addiRefrescarTarifas();return false" style="color:var(--primary)">🔄 Actualizar precios</a></div>`;
    if(r.version) h+=`<div style="font-size:10.5px;color:var(--gray);margin-top:6px">Apps Script: ${escHtml(r.version)}</div>`;
    if((r.descartadas||[]).length) h+=`<details style="margin-top:8px;font-size:12px;color:var(--gray)"><summary style="cursor:pointer">No disponibles para este envío (${r.descartadas.length})</summary>
      ${r.descartadas.map(d=>`<div style="padding:4px 0 0 10px">• <b>${escHtml(d.transportadora)}</b>: ${escHtml(d.motivo)}${d.detalle?` <a href="#" data-t="${escHtml(d.detalle)}" onclick="addiCopiar(this.dataset.t,this);return false" style="color:var(--primary);font-size:11px">📋 Copiar datos técnicos</a>`:''}</div>`).join('')}</details>`;
    return h;
  };
  if(!r.ok){ g('am-tarifas').innerHTML=`<div style="color:#c53030;font-size:13px">${escHtml(r.mensaje||'No se pudo cotizar')}</div>`+extra(); return; }
  _addiTarifas=r.tarifas; _addiTarifaSel=null;
  const masBarata=_addiTarifas[0], masRapida=_addiTarifas.filter(t=>t.dias!=null).sort((a,c)=>a.dias-c.dias||a.total-c.total)[0];
  g('am-tarifas').innerHTML=`<div style="font-weight:700;font-size:13px;margin-bottom:8px">Elige la transportadora</div>`+_addiTarifas.map((t,i)=>`
    <label style="display:flex;gap:10px;align-items:center;border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:6px;cursor:pointer" class="am-tarifa">
      <input type="radio" name="am-t" value="${i}" onchange="addiElegirTarifa(${i})" style="accent-color:#1a1a1a">
      <span style="flex:1"><b style="font-size:13px">${escHtml(t.transportadora)}</b> <span style="font-size:12px;color:var(--gray)">${escHtml(t.servicio)}</span>
        ${t.aviso?`<span style="display:block;font-size:11px;color:#b7791f">⚠️ ${escHtml(t.aviso)}</span>`:''}
        <span style="display:block;font-size:11.5px;color:var(--gray)">${t.dias!=null?t.dias+' día(s) hábiles':'Tiempo no informado'}${t===masBarata?' · <b style="color:#276749">Más económica</b>':''}${t===masRapida&&t!==masBarata?' · <b style="color:#2b6cb0">Más rápida</b>':''}</span></span>
      <b style="font-size:14px">${addiPesos(t.total)}</b>
    </label>`).join('')+extra();
  g('am-tarifas').scrollIntoView({behavior:'smooth',block:'start'});
}
async function addiRefrescarTarifas(){
  if(!_addiCotId) return addiCotizar();
  const box=g('am-tarifas'); box.style.opacity='.55';
  const r=await addiLlamar('sky_cotizacion',{cotizacionId:_addiCotId});
  if(!g('addi-modal')) return;
  box.style.opacity='';
  addiPintarTarifas(r);
}
function addiElegirTarifa(i){
  _addiTarifaSel=_addiTarifas[i];
  document.querySelectorAll('.am-tarifa').forEach((el,k)=>{ el.style.borderColor=k===i?'#1a1a1a':'var(--border)'; el.style.background=k===i?'#faf8f6':''; });
  g('am-pie').innerHTML=`<button class="a-btn-outline" onclick="g('addi-modal').remove()">Cancelar</button>
    <button class="a-btn-outline" onclick="addiCotizar()">💲 Volver a cotizar</button>
    <button class="a-btn" id="am-crear" onclick="addiCrearGuia()" style="background:#276749">✅ Crear guía con ${escHtml(_addiTarifaSel.transportadora)} · ${addiPesos(_addiTarifaSel.total)}</button>`;
}
async function addiCrearGuia(){
  const t=_addiTarifaSel, p=_addiPed; if(!t||!p) return;
  const dest=addiDatosDestino();
  if(!confirm('¿Crear la guía con '+t.transportadora+' por '+addiPesos(t.total)+'? Skydropx la cobra de tu saldo.')) return;
  const b=g('am-crear'); b.disabled=true; b.textContent='Creando guía…';
  const r=await addiLlamar('sky_guia',{pedidoId:p.id,tarifaId:t.id,transportadora:t.transportadora,destino:dest,contenido:g('am-cont').value.trim()});
  if(!r.ok){ b.disabled=false; b.textContent='✅ Crear guía con '+t.transportadora+' · '+addiPesos(t.total); showToast(r.mensaje||'No se pudo crear la guía','error');
    g('am-tarifas').insertAdjacentHTML('afterbegin',`<div style="background:#fff4e5;color:#8a4b00;border-radius:10px;padding:10px 12px;font-size:12.5px;margin-bottom:10px">❌ ${escHtml(r.mensaje||'')}</div>`); return; }
  const guia={pedidoId:p.id,cliente:dest.nombre,ciudad:dest.ciudad,transportadora:r.transportadora||t.transportadora,servicio:t.servicio,total:t.total,dias:t.dias,
    guia:r.guia||'',etiqueta:r.etiqueta||'',envioId:r.envioId||'',pendiente:!!r.pendiente,fecha:new Date().toISOString()};
  if(p.manual){ guia.manual=true; guia.estadoFuera='enviado'; guia.datos={cliente:dest.nombre,telefono:dest.telefono,direccion:dest.direccion,complemento:dest.complemento,barrio:dest.barrio,ciudad:dest.ciudad,departamento:dest.departamento,referencia:dest.referencia,
    total:p.total||0,productos:(p.items||[]).map(i=>({nombre:i.nombre,cantidad:i.cantidad,precio:i.precio})),numero:p.numero||''}; }
  if(g('am-seguro')&&g('am-seguro').checked&&guia.envioId){
    const rs=await addiLlamar('sky_proteger',{envioId:guia.envioId,valor:Number(g('am-valor').value)||p.valorProductos});
    guia.protegido=!!rs.ok; if(rs.ok) showToast(rs.mensaje||'Envío asegurado ✓','success'); else setTimeout(()=>addiModalSimple('🛡️ La guía se creó, pero no se pudo asegurar',`<div style="font-size:13px;line-height:1.5">${escHtml(rs.mensaje||'Error desconocido')}</div><button class="a-btn-outline" style="margin-top:12px" data-t="${escHtml(rs.mensaje||'')}" onclick="addiCopiar(this.dataset.t,this)">📋 Copiar el error</button>`),400);
  }
  guia.cancelada=false;
  try{ await fdb.collection('guias').doc(p.id).set(guia,{merge:true}); }catch(e){}
  _addiGuias[p.id]=guia; addiCargarSaldo();
  g('am-cuerpo').innerHTML=`<div style="text-align:center;padding:26px 6px">
    <div style="font-size:40px">✅</div><div style="font-weight:700;font-size:16px;margin:6px 0">Guía creada con ${escHtml(guia.transportadora)}</div>
    <div style="font-size:14px">Número de guía: <b>${escHtml(guia.guia||'se está generando…')}</b></div>
    ${guia.etiqueta?`<a href="${escHtml(guia.etiqueta)}" target="_blank" rel="noopener" class="a-btn" style="display:inline-block;margin-top:16px;background:#1a1a1a;text-decoration:none">📄 Descargar etiqueta (PDF)</a>`:`<div style="font-size:12.5px;color:var(--gray);margin-top:12px">La etiqueta tarda un poco. En la lista toca "🔄 Actualizar guía" en un minuto.</div>`}
  </div>`;
  g('am-pie').innerHTML=`<button class="a-btn" onclick="g('addi-modal').remove()" style="background:#1a1a1a">Listo</button>`;
  pintarPedidosAddi();
  if(guia.etiqueta) addiGuiaTelegram(p.id);
}
// Manda la etiqueta a tu Telegram con los datos del cliente (una sola vez por guía)
async function addiGuiaTelegram(id,pdf){
  const gu=_addiGuias[id]; if(!gu||gu.tgEnviada||(!gu.etiqueta&&!pdf)) return;
  gu.tgEnviada=true;
  const r=await addiLlamar('addi_tg_guia',{pedidoId:id,guia:gu.guia||'',transportadora:gu.propia?'Envío Artemisa':(gu.transportadora||''),etiqueta:pdf?'':(gu.etiqueta||''),rastreoUrl:gu.rastreoUrl||'',pdf:pdf||'',manual:gu.manual?gu.datos:null});
  if(r&&r.ok){ fdb.collection('guias').doc(id).set({tgEnviada:true},{merge:true}).catch(()=>{}); showToast('📲 Guía enviada a tu Telegram','success'); }
  else { gu.tgEnviada=false; showToast('📲 No se pudo mandar la guía a Telegram: '+((r&&r.mensaje)||'sin respuesta'),'error'); }
}
async function addiActualizarGuia(id){
  const gu=_addiGuias[id]; if(!gu||!gu.envioId){ showToast('Ese pedido no tiene envío registrado','error'); return; }
  showToast('Consultando Skydropx…','success');
  const r=await addiLlamar('sky_consultar',{envioId:gu.envioId});
  if(!r.ok){ showToast(r.mensaje||'No se pudo consultar','error'); return; }
  const cambios={guia:r.guia||gu.guia||'',etiqueta:r.etiqueta||gu.etiqueta||'',pendiente:!!r.pendiente,estado:r.estado||''};
  try{ await fdb.collection('guias').doc(id).set(cambios,{merge:true}); }catch(e){}
  Object.assign(gu,cambios); pintarPedidosAddi();
  showToast(cambios.etiqueta?'Etiqueta lista ✓':'Skydropx aún está generando la etiqueta','success');
  if(cambios.etiqueta) addiGuiaTelegram(id);
}

// ══ INIT ══
loadCart();
renderStoreGrid('Todos');
renderDestacados();
renderReviews();
cargarProductosFirebase();
cargarContenidoFirebase();
cargarColoresFirebase();
cargarReviewsFirebase();
cargarEnviosFirebase();
cargarCategoriasFirebase();
aplicarBotonesPago({});
cargarBotonesPago();
cargarPromoBanner();
cargarTemporada();
cargarCuponesFirebase();
cargarComentarios();
activarLivePreview();
activarReveal();