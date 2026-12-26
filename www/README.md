# Frolanthanis

## Run in Termux
    pkg install python unzip
    unzip frolanthanis.zip -d ~/frolanthanis-v2
    cd ~/frolanthanis-v2
    python -m http.server 8000 --bind 127.0.0.1
Open http://127.0.0.1:8000. Use the same address and port as before, or the browser will not see your saved data.

## Updating and resetting the cache
Export a backup first (SYS > Export all data).
- Normal update: reload, then tap Reload on the "new version" bar.
- Stuck on the old version: close every tab of the app and reopen it.
- Desktop DevTools: Application > Service Workers > Unregister, and delete the fos-shell cache.
- On a phone, "Clear site data" also deletes your entries, goals and documents. Restore from your backup with Docs > Import .json (chat history and API URL are not included).
- When you change any file, bump CACHE in sw.js.

## Optional chat API
Set a URL under SYS. It receives POST {"message": "...", "history": [{"t": "...", "me": true}]} and returns {"reply": "..."}.
It needs CORS enabled if on another origin. It is only used when no built-in command matches.

## Graph scoring
Radar, per day in the range: Research 1 note, Study 30 min, Exercise 20 min = 100%. Accuracy is correct/graded answers. Consistency is active days/days.
