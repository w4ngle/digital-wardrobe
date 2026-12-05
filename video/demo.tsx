import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';

const ink = '#26372d';
const paper = '#f3f0e9';
const soft = '#e8e4da';
const muted = '#777c70';
const items = [
  ['cream-sweater.webp', 'Кремовый свитер', 'Трикотаж'],
  ['blue-jeans.webp', 'Прямые джинсы', 'Деним'],
  ['camel-coat.webp', 'Пальто camel', 'Верхняя одежда'],
  ['brown-loafers.webp', 'Кожаные лоферы', 'Обувь'],
  ['catalog-v3-white-linen-shirt.webp', 'Льняная рубашка', 'Рубашки'],
  ['beige-trousers.webp', 'Бежевые брюки', 'Брюки'],
];
const photo = (n: number) => <Img src={staticFile(`demo-items/${items[n][0]}`)} style={{width:'100%',height:'100%',objectFit:'cover'}} />;
const ease = (f: number, a: number, b: number) => interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
const Tag = ({children, active=false}: {children:React.ReactNode;active?:boolean}) => <span style={{display:'inline-flex',alignItems:'center',padding:'13px 22px',borderRadius:50,background:active?ink:'#f0eee7',color:active?'#fff':ink,fontSize:21,fontWeight:600,whiteSpace:'nowrap'}}>{children}</span>;
const Header = ({eyebrow,title,detail}: {eyebrow:string;title:string;detail:string}) => <><div style={{fontSize:18,fontWeight:700,letterSpacing:3,color:muted}}>{eyebrow}</div><div style={{fontFamily:'Georgia,serif',fontSize:55,lineHeight:1.04,letterSpacing:-1.5,marginTop:16}}>{title}</div><div style={{fontSize:23,color:muted,marginTop:16,lineHeight:1.35}}>{detail}</div></>;
const Phone = ({children,tab='Гардероб'}: {children:React.ReactNode;tab?:string}) => <div style={{position:'absolute',top:560,left:104,width:872,height:1155,borderRadius:55,background:paper,border:'10px solid #293d31',overflow:'hidden',boxShadow:'0 36px 80px #1c2a2040'}}><div style={{height:52,display:'flex',justifyContent:'space-between',padding:'18px 42px 0',fontSize:18,fontWeight:700}}><span>9:41</span><span>●●●  ▰</span></div><div style={{padding:'30px 42px 105px',height:'100%',boxSizing:'border-box',overflow:'hidden'}}>{children}</div><div style={{position:'absolute',bottom:0,left:0,right:0,height:92,background:'#fffdfa',borderTop:'1px solid #e1ddd3',display:'flex',alignItems:'center',justifyContent:'space-around'}}>{['Сегодня','Гардероб','Подбор','Образы','Календарь'].map((name,i)=><div key={name} style={{textAlign:'center',fontSize:15,color:name===tab?ink:'#91958b',fontWeight:name===tab?700:500}}><div style={{fontSize:26,lineHeight:1.3}}>{['⌂','▦','✦','◫','▣'][i]}</div>{name}</div>)}</div></div>;
const ItemCard = ({n}: {n:number}) => <div style={{background:'#fffdfa',borderRadius:20,overflow:'hidden',border:'1px solid #e9e5dc'}}><div style={{height:242,background:soft}}>{photo(n)}</div><div style={{padding:'14px 18px'}}><div style={{fontSize:21,fontWeight:700}}>{items[n][1]}</div><div style={{fontSize:16,color:muted,marginTop:5}}>{items[n][2]}</div></div></div>;
const scenes = [
  {number:'01 / 05',eyebrow:'МЕНЬШЕ ПОИСКА',title:'Знакомо: вещи есть,\nа надеть нечего?',sub:'Когда гардероб разбросан, решение занимает больше времени.'},
  {number:'02 / 05',eyebrow:'ДОБАВЛЕНИЕ',title:'Начните с фото.',sub:'Добавьте вещь. ИИ предложит описание — детали можно поправить вручную.'},
  {number:'03 / 05',eyebrow:'КАТАЛОГ',title:'Всё на виду.',sub:'Фильтруйте вещи по категории, сезону и цвету.'},
  {number:'04 / 05',eyebrow:'ОБРАЗЫ',title:'Соберите сочетание.',sub:'Комбинируйте свои вещи и сохраняйте готовые образы.'},
  {number:'05 / 05',eyebrow:'ПЛАН НА НЕДЕЛЮ',title:'Утро уже проще.',sub:'Выберите день и сохраните образ в календаре.'},
];
export const Demo = () => {
  const frame = useCurrentFrame();
  const scene = Math.min(4,Math.floor(frame/120));
  const local = frame-scene*120;
  const enter = ease(local,0,15);
  const leave = scene===4 ? 1 : 1-ease(local,106,120);
  const alpha = Math.min(enter,leave);
  const rise = interpolate(enter,[0,1],[32,0]);
  const meta = scenes[scene];
  return <AbsoluteFill style={{background:paper,color:ink,fontFamily:'Arial, sans-serif',overflow:'hidden'}}>
    <div style={{position:'absolute',left:-250,top:-410,width:1320,height:1320,borderRadius:'50%',background:scene===4?'#dce4d9':'#e3e7dd'}} />
    <div style={{position:'absolute',left:0,right:0,top:0,height:13,background:ink}} />
    <div style={{position:'absolute',top:85,left:104,fontSize:20,fontWeight:700,letterSpacing:3}}>ЛИЧНЫЙ ГАРДЕРОБ</div>
    <div style={{position:'absolute',top:88,right:104,fontSize:20,color:muted}}>{meta.number}</div>
    <div style={{opacity:alpha,transform:`translateY(${rise}px)`}}>
      {(scene!==4||local<72)&&<div style={{position:'absolute',top:184,left:104,right:90}}><div style={{fontSize:20,fontWeight:700,letterSpacing:4,color:'#738473'}}>{meta.eyebrow}</div><div style={{fontFamily:'Georgia,serif',fontSize:76,lineHeight:1.05,letterSpacing:-2.5,whiteSpace:'pre-line',marginTop:26}}>{meta.title}</div><div style={{fontSize:28,lineHeight:1.38,color:'#5b665b',marginTop:25,maxWidth:850}}>{meta.sub}</div></div>}
      {scene===0&&<Phone><Header eyebrow="МОЙ ГАРДЕРОБ" title="Что надеть сегодня?" detail="Соберите всё любимое в одном месте"/><div style={{marginTop:40,display:'grid',gridTemplateColumns:'1fr 1fr',gap:18}}>{[0,1,2,3].map(n=><ItemCard key={n} n={n}/>)}</div><div style={{position:'absolute',left:40,right:40,bottom:112,background:'#fffdfa',padding:26,borderRadius:22,fontSize:23,boxShadow:'0 8px 26px #26372d18'}}>36 вещей · 8 готовых образов</div></Phone>}
      {scene===1&&<Phone><Header eyebrow="НОВАЯ ВЕЩЬ" title="Добавить вещь" detail="Фото из вашей галереи"/><div style={{display:'flex',gap:23,marginTop:34}}><div style={{width:330,height:398,background:soft,borderRadius:23,overflow:'hidden'}}>{photo(0)}</div><div style={{flex:1,paddingTop:15}}><div style={{fontSize:18,color:'#738473',fontWeight:700,letterSpacing:2}}>✦ ИИ РАСПОЗНАЛ</div><div style={{fontSize:32,fontWeight:700,marginTop:18}}>Кремовый свитер</div><div style={{fontSize:22,color:muted,marginTop:16,lineHeight:1.45}}>Трикотаж<br/>Кремовый · Осень / зима</div><div style={{marginTop:30}}><Tag>✎ Изменить вручную</Tag></div></div></div><div style={{marginTop:34,padding:24,border:'1px solid #d5dacd',borderRadius:20,background:'#f9faf5',fontSize:22,lineHeight:1.4}}>Название, цвет, сезон и категория — всё под вашим контролем.</div><div style={{marginTop:28,background:ink,color:'#fff',textAlign:'center',padding:22,borderRadius:20,fontSize:24,fontWeight:700}}>Сохранить в гардероб</div></Phone>}
      {scene===2&&<Phone><Header eyebrow="МОИ ВЕЩИ · 36" title="Гардероб" detail="Найдите нужное за пару касаний"/><div style={{display:'flex',gap:10,margin:'26px 0 15px'}}><Tag active>Все вещи</Tag><Tag>Верх</Tag><Tag>Брюки</Tag></div><div style={{display:'flex',gap:10,marginBottom:24}}><Tag>Осень / зима ⌄</Tag><Tag>Цвет ⌄</Tag></div><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:17}}>{[0,1,4,5].map(n=><ItemCard key={n} n={n}/>)}</div></Phone>}
      {scene===3&&<Phone tab="Образы"><Header eyebrow="НОВЫЙ ОБРАЗ" title="Тихий выходной" detail="Четыре вещи из вашего гардероба"/><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:13,marginTop:26}}>{[0,1,2,3].map(n=><div key={n} style={{height:303,borderRadius:18,background:soft,overflow:'hidden',position:'relative'}}>{photo(n)}<div style={{position:'absolute',bottom:9,left:10,background:'#fffdfae8',borderRadius:30,padding:'6px 12px',fontSize:16,fontWeight:700}}>{items[n][1]}</div></div>)}</div><div style={{background:ink,color:'#fff',padding:22,borderRadius:18,textAlign:'center',fontSize:23,fontWeight:700,marginTop:25}}>Сохранить образ</div></Phone>}
      {scene===4&&local<72&&<Phone tab="Календарь"><Header eyebrow="ПЛАНИРОВАНИЕ" title="Календарь образов" detail="Декабрь 2026"/><div style={{display:'flex',gap:11,margin:'37px 0 27px'}}>{['ПН 7','ВТ 8','СР 9','ЧТ 10','ПТ 11'].map((day,i)=><div key={day} style={{flex:1,textAlign:'center',padding:'21px 0',borderRadius:16,background:i===2?ink:'#fffdfa',color:i===2?'#fff':ink,fontSize:19,fontWeight:700}}>{day}</div>)}</div><div style={{fontSize:24,fontWeight:700,marginBottom:22}}>Среда, 9 декабря</div><div style={{display:'flex',background:'#fffdfa',borderRadius:23,overflow:'hidden',border:'1px solid #e5e0d6'}}><div style={{width:260,height:355,display:'grid',gridTemplateColumns:'1fr 1fr'}}>{[0,1,2,3].map(n=><div key={n} style={{overflow:'hidden'}}>{photo(n)}</div>)}</div><div style={{padding:'32px 26px',flex:1}}><div style={{fontSize:18,color:'#738473',fontWeight:700,letterSpacing:2}}>СОХРАНЕНО ✓</div><div style={{fontFamily:'Georgia,serif',fontSize:35,marginTop:18}}>Тихий выходной</div><div style={{fontSize:20,color:muted,marginTop:16}}>4 вещи · на каждый день</div></div></div><div style={{fontSize:22,color:muted,marginTop:31,lineHeight:1.4}}>Любимые сочетания всегда под рукой — именно тогда, когда нужны.</div></Phone>}
      {scene===4&&local>=72&&<div style={{position:'absolute',top:610,left:104,right:104,textAlign:'center',opacity:ease(local,72,82)}}><div style={{fontFamily:'Georgia,serif',fontSize:54,marginBottom:30}}>Откройте гардероб</div><div style={{display:'inline-block',background:'#fff',padding:34,borderRadius:28,boxShadow:'0 20px 60px #26372d22'}}><Img src={staticFile('demo-qr.svg')} style={{display:'block',width:470,height:470}} /></div><div style={{fontSize:26,marginTop:32}}>Наведите камеру на QR-код</div><div style={{fontSize:22,color:muted,marginTop:12}}>t.me/w4rdrobe_bot</div></div>}
    </div>
    <div style={{position:'absolute',bottom:78,left:104,right:104,display:'flex',alignItems:'center',gap:18}}><div style={{fontSize:19,fontWeight:700,letterSpacing:2}}>ГАРДЕРОБ</div><div style={{height:3,flex:1,background:'#c5cec2'}}><div style={{width:`${frame/659*100}%`,height:'100%',background:ink}}/></div><div style={{fontSize:19}}>{String(scene+1).padStart(2,'0')} / 05</div></div>
  </AbsoluteFill>;
};
