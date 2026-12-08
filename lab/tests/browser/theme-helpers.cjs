const {expect,card,baseURL}=require('./fixtures.cjs');
async function chooseTheme(page,theme,dark,viewPath='/hki-lab/demo'){
  await page.goto(baseURL+'/profile');
  await page.getByRole('button',{name:/^Tema /}).click();
  await page.getByRole('option',{name:theme,exact:true}).click();
  await page.getByRole('radio',{name:dark?'Scuro':'Chiaro',exact:true}).click();
  await page.goto(baseURL+viewPath);
  await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  await expect.poll(()=>card(page).evaluate(c=>c._hass.selectedTheme)).toEqual({theme,dark});
}
module.exports={chooseTheme};
