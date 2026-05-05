import express from 'express';
import { PrismaClient } from './generated/prisma/index.js';

const app = express();
const prisma = new PrismaClient();
const PORT = 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const CATEGORY_LABELS = {
  sale:    '📦 Продаж',
  service: '🔧 Послуги',
  job:     '💼 Робота',
  other:   '📌 Інше',
};

const PER_PAGE = 10;

function formatDate(date) {
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date));
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET / — головна сторінка
app.get('/', async (req, res, next) => {
  const { search = '', sort = 'newest', page = '1' } = req.query;

  const pageNum = Math.max(1, Number(page) || 1);

  // Фільтр
  const where = {};
  if (search.trim()) {
    where.title = { contains: search.trim() };
  }

  // Сортування
  const orderBy = { createdAt: sort === 'oldest' ? 'asc' : 'desc' };

  // Пагінація
  const skip = (pageNum - 1) * PER_PAGE;

  const [announcements, total] = await Promise.all([
    prisma.announcement.findMany({ where, orderBy, skip, take: PER_PAGE }),
    prisma.announcement.count({ where }),
  ]);

  const totalPages = Math.ceil(total / PER_PAGE);

  res.render('index', {
    announcements,
    search,
    sort,
    currentPage: pageNum,
    totalPages,
    categoryLabels: CATEGORY_LABELS,
    formatDate,
  });
});

// GET /announcements — форма створення
app.get('/announcements', (req, res) => {
  res.render('new', { errors: {}, data: null });
});

// POST /announcements — обробка форми
app.post('/announcements', async (req, res, next) => {
  const { title, description, price, category, contactInfo } = req.body;
  const errors = {};

  if (!title || title.trim().length < 5) {
    errors.title = 'Назва має бути не менше 5 символів';
  } else if (title.trim().length > 100) {
    errors.title = 'Назва має бути не більше 100 символів';
  }

  if (!description || description.trim().length < 10) {
    errors.description = 'Опис має бути не менше 10 символів';
  }

  const validCategories = ['sale', 'service', 'job', 'other'];
  if (!validCategories.includes(category)) {
    errors.category = 'Оберіть категорію';
  }

  if (!price || isNaN(price) || Number(price) <= 0) {
    errors.price = 'Ціна має бути додатнім числом';
  }

  if (!contactInfo || contactInfo.trim().length < 5) {
    errors.contactInfo = 'Контактна інформація має бути не менше 5 символів';
  }

  if (Object.keys(errors).length > 0) {
    return res.render('new', { errors, data: req.body });
  }

  const announcement = await prisma.announcement.create({
    data: {
      title: title.trim(),
      description: description.trim(),
      price: Number(price),
      category,
      contactInfo: contactInfo.trim(),
    },
  });

  res.redirect(`/announcements/${announcement.id}`);
});

// GET /announcements/:id — перегляд оголошення
app.get('/announcements/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (isNaN(id)) {
    return res.status(404).render('404', { message: 'Оголошення не знайдено' });
  }

  const announcement = await prisma.announcement.findUnique({ where: { id } });

  if (!announcement) {
    return res.status(404).render('404', { message: 'Оголошення не знайдено' });
  }

  res.render('announcement', {
    announcement,
    categoryLabels: CATEGORY_LABELS,
    formatDate,
  });
});

// DELETE /announcements/:id — видалення оголошення
app.delete('/announcements/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  await prisma.announcement.delete({ where: { id } });
  res.status(204).end();
});

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).render('404', { message: 'Сторінку не знайдено' });
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { error: err });
});

app.listen(PORT, () => {
  console.log(`✅ Сервер запущено: http://localhost:${PORT}`);
});
