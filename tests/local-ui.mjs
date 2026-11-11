// Requires Playwright and Chromium: npm install --no-save playwright && npx playwright install chromium
import { chromium } from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
fs.mkdirSync('test-results', { recursive: true });
const proc=spawn('npm',['run','dev','--','--port','3101'],{cwd:process.cwd(),env:{...process.env,VITE_SUPABASE_URL:'',VITE_SUPABASE_PUBLISHABLE_KEY:'',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore',detached:true});
let browser;
try {
 for(let i=0;i<50;i++){try{await fetch('http://localhost:3101/101');break}catch{} await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>console.log('PAGEERROR',e.message));
 await page.goto('http://localhost:3101/101');
 await page.getByRole('button',{name:'前往管理員監看新增品項'}).click();
 await page.getByRole('button',{name:'商品與價錢'}).click();
 await page.getByRole('button',{name:'新增品項',exact:true}).click();
 await page.getByPlaceholder('如：嚴選當季綜合水果碗').fill('測試甜點');
 await page.locator('input[type=number]').fill('25');
 await page.locator('select').selectOption('__custom__');
 await page.getByRole('textbox',{name:'自訂分類名稱'}).fill('甜點');
 await page.getByRole('button',{name:'儲存品項',exact:true}).click();
 await page.getByRole('heading',{name:'測試甜點',exact:true}).waitFor();
 if(!await page.getByText('甜點',{exact:true}).count())throw new Error('custom category missing');
 await page.screenshot({path:'test-results/local-custom-category-desktop.png'});
 await page.getByRole('button',{name:'組長結帳',exact:true}).click();
 await page.getByRole('button',{name:'甜點',exact:true}).click();
 await page.getByRole('button',{name:/測試甜點/}).click();
 await page.getByRole('button',{name:'剛好',exact:true}).click();
 await page.getByRole('button',{name:'確認出單 (NT$25)',exact:true}).click();
 await page.getByRole('button',{name:'關閉',exact:true}).waitFor();
 await page.screenshot({path:'test-results/local-cash-receipt.png'});
 await page.getByRole('button',{name:'關閉',exact:true}).click();
 const tx=await page.evaluate(()=>JSON.parse(localStorage.getItem('101_fruit_bowl_clean_transactions_v2')));
 if(tx.length!==1 || tx[0].paymentMethod!=='cash' || tx[0].totalAmount!==25 || tx[0].orderNumber!=='#101-0001')throw new Error('cash state incorrect');
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:/測試甜點/}).click();
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('mobile page overflows');
 await page.screenshot({path:'test-results/local-custom-pos-mobile.png'});
 await page.goto('http://localhost:3101/test-local-b');
 await page.getByRole('heading',{name:'目前攤位菜單尚未建立品項'}).waitFor();
 if(await page.getByText('測試甜點',{exact:true}).count())throw new Error('local shop isolation failed');
 await page.screenshot({path:'test-results/local-second-shop-empty.png'});
 await page.screenshot({path:'test-results/local-custom-pos-desktop.png'});
 console.log('PASS custom category create, save, POS filter; cash checkout and receipt; mobile cart; local second-shop isolation');
} finally {await browser?.close();try{process.kill(-proc.pid,'SIGTERM')}catch{}}
