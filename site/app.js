const gallery = JSON.parse(document.getElementById('gallery-data').textContent);
const root = document.getElementById('gallery');

gallery.forEach((photo, index) => {
  const article = document.createElement('article');
  article.className = 'photo-card';
  const figure = document.createElement('figure');
  const image = document.createElement('img');
  image.src = photo.src;
  image.alt = photo.alt;
  image.loading = index < 2 ? 'eager' : 'lazy';
  image.decoding = 'async';
  const caption = document.createElement('figcaption');
  const number = document.createElement('span');
  number.className = 'number';
  number.textContent = String(index + 1).padStart(2, '0');
  const title = document.createElement('h2');
  title.textContent = photo.title;
  const description = document.createElement('p');
  description.textContent = photo.description;
  caption.append(number, title, description);
  figure.append(image, caption);
  article.append(figure);
  root.append(article);
});

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) entry.target.classList.add('visible');
  });
}, { threshold: 0.12 });

document.querySelectorAll('.photo-card').forEach((card) => observer.observe(card));
