// Explicit original-file mapping: all 25 remote files were verified byte-for-byte.
// User uploads never use this host.
export const DEMO_IMAGE_BASE='https://josueomarm22.sg-host.com/';
export const DEMO_IMAGE_FILES={
  "agua-01.jpeg": "WhatsApp Image 2026-10-28 at 23.08.03.jpeg",
  "agua-02.jpeg": "WhatsApp Image 2026-10-28 at 23.07.53.jpeg",
  "agua-03.jpeg": "WhatsApp Image 2026-10-28 at 23.07.39.jpeg",
  "agua-04.jpeg": "WhatsApp Image 2026-10-28 at 23.07.26 (3).jpeg",
  "agua-05.jpeg": "WhatsApp Image 2026-10-28 at 23.07.26 (2).jpeg",
  "agua-06.jpeg": "WhatsApp Image 2026-10-28 at 23.07.26 (1).jpeg",
  "agua-07.jpeg": "WhatsApp Image 2026-10-28 at 23.07.26.jpeg",
  "agua-08.jpeg": "WhatsApp Image 2026-10-28 at 23.06.43.jpeg",
  "agua-09.jpeg": "WhatsApp Image 2026-10-28 at 23.06.42 (4).jpeg",
  "agua-10.jpeg": "WhatsApp Image 2026-10-28 at 23.06.42 (3).jpeg",
  "agua-11.jpeg": "WhatsApp Image 2026-10-28 at 23.06.42 (2).jpeg",
  "agua-12.jpeg": "WhatsApp Image 2026-10-28 at 23.06.42 (1).jpeg",
  "agua-13.jpeg": "WhatsApp Image 2026-10-28 at 23.06.42.jpeg",
  "agua-14.jpeg": "WhatsApp Image 2026-10-28 at 23.05.27 (3).jpeg",
  "agua-15.jpeg": "WhatsApp Image 2026-10-28 at 23.05.27 (2).jpeg",
  "agua-16.jpeg": "WhatsApp Image 2026-10-28 at 23.05.27 (1).jpeg",
  "agua-17.jpeg": "WhatsApp Image 2026-10-28 at 23.05.27.jpeg",
  "agua-18.jpeg": "WhatsApp Image 2026-10-28 at 23.05.26 (4).jpeg",
  "agua-19.jpeg": "WhatsApp Image 2026-10-28 at 23.05.26 (3).jpeg",
  "agua-20.jpeg": "WhatsApp Image 2026-10-28 at 23.05.26 (2).jpeg",
  "agua-21.jpeg": "WhatsApp Image 2026-10-28 at 23.05.26 (1).jpeg",
  "agua-22.jpeg": "WhatsApp Image 2026-10-28 at 23.05.26.jpeg",
  "agua-23.jpeg": "WhatsApp Image 2026-10-28 at 23.05.25 (2).jpeg",
  "agua-24.jpeg": "WhatsApp Image 2026-10-28 at 23.05.25 (1).jpeg",
  "agua-25.jpeg": "WhatsApp Image 2026-10-28 at 23.05.25.jpeg"
};
export const demoImageUrl=name=>DEMO_IMAGE_FILES[name]?DEMO_IMAGE_BASE+encodeURIComponent(DEMO_IMAGE_FILES[name]):undefined;
const demoUrls=new Set(Object.keys(DEMO_IMAGE_FILES).map(demoImageUrl));
const localDemoPhoto=/^\/demo\/user\/(agua-\d{2}\.jpeg)$/;
export const isDemoCdnPhoto=photo=>demoUrls.has(photo);
export function externalDemoReport(report){
 const match=report.demo===true&&typeof report.photo==='string'&&report.photo.match(localDemoPhoto);
 const photo=match&&demoImageUrl(match[1]);
 return photo?{...report,photo}:report;
}
