const preferredTheme=localStorage.getItem('everything-theme');
document.documentElement.dataset.theme=preferredTheme==='dark'||(preferredTheme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
const form=document.querySelector('form');
const button=form.querySelector('button');
const status=document.querySelector('.status');
const platform=form.dataset.platform;
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const url=form.querySelector('input').value.trim();
  let parsed;
  try{parsed=new URL(url)}catch{status.textContent='Paste a full link starting with https://';status.classList.add('error');return}
  const hosts=platform==='youtube'?['youtube.com','www.youtube.com','m.youtube.com','youtu.be']:['instagram.com','www.instagram.com'];
  if(parsed.protocol!=='https:'||!hosts.includes(parsed.hostname)){
    status.textContent=`Paste a ${platform==='youtube'?'YouTube':'Instagram'} link.`;status.classList.add('error');return;
  }
  button.disabled=true;button.textContent='Preparing…';status.classList.remove('error');status.textContent='Retrieving media. This can take a little while.';
  try{
    const response=await fetch('/api/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform,url})});
    if(!response.ok){let message='Download unavailable.';try{message=(await response.json()).error||message}catch{}throw Error(message)}
    const file=await response.blob();
    const header=response.headers.get('Content-Disposition')||'';
    const filename=header.match(/filename="([^"]+)"/)?.[1]||`${platform}-download`;
    const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    status.textContent='Download ready. Check your downloads folder.';
  }catch(error){status.classList.add('error');status.textContent=error.message||'Download unavailable.'}
  finally{button.disabled=false;button.textContent='Download'}
});
