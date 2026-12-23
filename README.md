# Sports photography website (with private admin page)

Public pages: homepage, portfolio categories, event pages, private client galleries.
Private admin page: `/admin` (nothing on the website links to it; you open it by typing the address and logging in).

## One-time setup on Cloudflare (free tier is enough to start)

Menu names in Cloudflare change now and then, so look for the closest match.

1. **Create a Cloudflare account** at cloudflare.com. Verify your email.
2. **Create storage for photos:** in the dashboard open **R2 Object Storage** and create a bucket named `photo-site`. Cloudflare may ask you to add a payment method to enable R2. You are only charged if you go over the free allowance (10 GB, 1 million writes and 10 million reads per month).
3. **Create the site:** open **Workers & Pages**, then **Create**, then **Pages**, then **Upload assets** (drag and drop). Name the project, then drag in the contents of this folder (or the zip file). `_worker.js` must be at the top level. Click **Deploy**.
4. **Connect the storage:** open your project, go to **Settings**, then **Bindings**, then **Add**, choose **R2 bucket**. Variable name: `BUCKET`. Bucket: `photo-site`. Save.
5. **Set your admin password:** in **Settings**, then **Variables and Secrets**, add a variable named `ADMIN_PASSWORD`, type **Secret**. Use a long password (4 random words is good).
6. **Deploy again:** upload the same folder once more (**Deployments**, then **Create new deployment**). New settings only apply to new deployments.
7. Open `https://YOUR-PROJECT.pages.dev/admin` and log in.

## Using the admin page
- **Calendar:** tap weekend dates to cycle green, red (booked), gray (unavailable). Saves instantly.
- **Site photos:** set the hero photo and add photos to each category. Use the star to pick the cover. Until you add photos, visitors see placeholders.
- **Events:** add an event (title, date, location), then add its photos and pick a cover. The 3 newest show on the homepage.
- **Client galleries:** create a gallery, add photos (file names become the photo names clients see), copy the private link and send it on WhatsApp.
- Photos are resized in your browser before upload (2000px for viewing, 800px for thumbnails), so uploads stay fast.

## Google Drive import (optional, one-time setup)
1. Go to console.cloud.google.com, create a project, and enable **Google Drive API**.
2. Create an **API key** (Credentials) and restrict it to the Drive API.
3. Add it in Cloudflare as a Secret named `GOOGLE_API_KEY`, then deploy again.
4. In Google Drive, share the folder as **Anyone with the link: Viewer**.
5. In a gallery in the admin page, paste the folder link and tap **Import photos**. Keep the page open until it finishes.

## Notes
- `data/` holds the starting sample content (shown until you save changes in the admin page). The sample gallery `x7dj29a` can be ignored or removed later.
- Your WhatsApp number, Instagram link and site name are in `data/site.json` (edit the file, then deploy again).
- Preview the public pages on your computer: `py dev-server.py`, then open http://localhost:8000. The admin page only works on Cloudflare.
