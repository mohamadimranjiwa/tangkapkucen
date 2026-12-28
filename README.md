# Sports photography website (with private admin page)

Public pages: homepage, portfolio categories, event pages, private client galleries.
Private admin page: `/admin` (nothing on the website links to it; you open it by typing the address and logging in).

## One-time setup on Cloudflare (free tier is enough to start)

Menu names in Cloudflare change now and then, so look for the closest match. The website is a Cloudflare **Worker** that redeploys by itself whenever files change in the GitHub repository.

1. **Create storage for photos first:** in the Cloudflare dashboard open **Storage & databases**, then **R2**, then **Overview**. Cloudflare asks you to complete a checkout to turn R2 on. Create a bucket named exactly `photo-site`. The site cannot deploy without it. You are only charged if you go over the free allowance (10 GB, 1 million writes and 10 million reads per month when last checked).
2. **Update the files in GitHub.** `worker.js`, `wrangler.jsonc` and `.assetsignore` must be at the top level of the repository, not inside another folder. The `data` folder must be there too. Cloudflare then deploys automatically. The storage connection is already set in `wrangler.jsonc`.
3. **Set your admin password:** open **Workers & Pages**, choose `tangkapkucen`, then **Settings**. Under **Variables and Secrets** select **Add**, type **Secret**, name `ADMIN_PASSWORD`, and use a long password (4 random words is good). Select **Deploy**.
4. Open `/admin` on your site's address and log in.

## Using the admin page
- **Calendar:** every day is open (green) until you change it, weekdays included. Tap a green date to open a popup, then add a booking or press Make unavailable (gray). Tap a gray date and press Make available to open it again. Clients can only ask for dates up to 2 months ahead.
- **Booking details:** saving the popup turns the date red. Tap a red date to see its details beside the calendar (below it on a phone), with Edit and Cancel booking. Cancelling deletes the details and makes the date green again. Only you can see the details. One booking per date.
- **Site photos:** set the hero photo and add photos to each category. Use the star to pick the cover. Until you add photos, visitors see placeholders.
- **Homepage sections:** in Site photos, switch Portfolio, Recent events, How it works, Availability calendar or FAQ on or off. Switching off only hides a section.
- **Photo sections:** in Site photos, add, rename, move or remove the cards under Portfolio. Old links keep working after a rename. Removing a section also deletes its photos.
- **Events:** add an event (title, date, location), then add its photos and choose its hero photo (the big photo at the top). If you choose none, the first photo is used. The 3 newest show on the homepage.
- **Client galleries:** create a gallery, add photos (file names become the photo names clients see), copy the private link and send it on WhatsApp. Switch on **Guests can download the original photos** when the client may keep them: guests then get Download buttons that give the untouched original files (iPhone: saved to Photos; Android and computer: the Downloads folder). It is off for every new gallery.
- **Order of photos:** drag a photo by its ⠿ handle, or tap the handle and type a place number. The first photo is shown first (and is the event's hero photo if you did not choose one).
- **Storage:** client galleries also keep the full original files, which use much more space. Cloudflare gives 10 GB free per month, then charges a small amount. Delete galleries you no longer need.
- Photos are resized in your browser before upload (2000px for viewing, 800px for thumbnails), so uploads stay fast.

## Google Drive import (optional, one-time setup)
1. Go to console.cloud.google.com, create a project, and enable **Google Drive API**.
2. Create an **API key** (Credentials) and restrict it to the Drive API.
3. Add it in Cloudflare as a Secret named `GOOGLE_API_KEY` (same place as the admin password), then select **Deploy**.
4. In Google Drive, share the folder as **Anyone with the link: Viewer**.
5. In a gallery in the admin page, paste the folder link and tap **Import photos**. Keep the page open until it finishes.

## Notes
- `data/` holds the starting sample content (shown until you save changes in the admin page). The sample gallery `x7dj29a` can be ignored or removed later.
- Your WhatsApp number, Instagram link and site name are in `data/site.json` (edit the file in GitHub and the site redeploys). Leave `"whatsapp": ""` empty to hide the number: the WhatsApp button disappears and messages go through Instagram. Put it back as `60XXXXXXXXX`.
- Preview the public pages on your computer: `py dev-server.py`, then open http://localhost:8000. The admin page only works on Cloudflare.
