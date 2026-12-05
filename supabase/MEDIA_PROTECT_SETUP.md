# Protected video playback (hub-media)

Until this is switched on, the Hub plays video, audio and images from a raw OneDrive link. Anyone who can play a clip can copy that link and download the file.

With protection on, those files are streamed through `hub-media` instead:
- the Hub gets a signed link that only works for 30 minutes and only for that one file;
- the link can't be opened or fetched as a download (address bar, fetch/XHR, iframes are refused) and is served inline with no file name and no caching;
- a link stops after about three full plays' worth of data;
- documents and other files are unchanged.

## Switch it on (3 steps, owner only)
1. Redeploy the function **without the gateway sign-in check** (the video element can't send headers; the function still checks the sign-in itself for every Hub request):
   `supabase functions deploy hub-media --no-verify-jwt`
2. Add the secret: Supabase → Edge Functions → Secrets → name **`MEDIA_PROXY`**, value `1`.
3. Hard-refresh the Hub and play a clip. To switch back, delete the secret.

Limits that remain: screen recording and phone cameras can't be blocked; a determined person can still capture the stream while watching. Use the watermark for that.
