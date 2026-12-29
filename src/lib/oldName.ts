/*
 * The app was called something else at first, and what it saved in the browser had names that began with that.
 * This moves a learner's saved things to the new names, so nobody loses their progress. It runs in the script at
 * the top of every page (app/layout.tsx), before anything reads them. Saved pages and recordings: see public/sw.js.
 */
export const OLD_PREFIX = "talkly";
export const NEW_PREFIX = "loudycat";

/** What is already under the new name stays. If a thing can't be moved, it is put back as it was. */
export const moveOldStorage = `(function(){try{
var s=localStorage,o=${JSON.stringify(OLD_PREFIX)};
Object.keys(s).forEach(function(k){
if(k.indexOf(o)!==0){return;}
var n=${JSON.stringify(NEW_PREFIX)}+k.slice(o.length),v=s.getItem(k);
s.removeItem(k);
if(s.getItem(n)===null){try{s.setItem(n,v);}catch(e){s.setItem(k,v);}}
});
}catch(e){}})();`;
