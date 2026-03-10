var express = require('express');
var router = express.Router();
const slugify = require('slugify');
const { getPool } = require('../db/mysql');

function parseImages(value) {
  if (!value) {
    return [];
  }
  if (Array.isArray(value)) {
    return value;
  }
  try {
    return JSON.parse(value);
  } catch (error) {
    return [];
  }
}

function toProductResponse(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    price: Number(row.price),
    description: row.description,
    images: parseImages(row.images),
    category: row.category_id,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

router.get('/', async function (req, res, next) {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT id, title, slug, price, description, images, category_id, is_deleted, created_at, updated_at FROM products WHERE is_deleted = 0 ORDER BY id DESC'
    );
    res.send(rows.map(toProductResponse));
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
});

router.get('/:id', async function (req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT id, title, slug, price, description, images, category_id, is_deleted, created_at, updated_at FROM products WHERE id = ? AND is_deleted = 0',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    res.send(toProductResponse(rows[0]));
  } catch (error) {
    res.status(404).send({ message: error.message });
  }
});

router.post('/', async function (req, res, next) {
  try {
    const title = req.body.title;
    if (!title || !String(title).trim()) {
      return res.status(400).send({ message: 'title is required' });
    }

    const categoryId = Number(req.body.category ?? req.body.category_id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).send({ message: 'category is required and must be a number' });
    }

    const description = req.body.description || '';
    const price = req.body.price === undefined ? 0 : Number(req.body.price);
    if (Number.isNaN(price) || price < 0) {
      return res.status(400).send({ message: 'price must be a non-negative number' });
    }

    const images = Array.isArray(req.body.images)
      ? req.body.images
      : ['https://i.imgur.com/ZANVnHE.jpeg'];

    const slug = slugify(String(title), {
      replacement: '-',
      remove: undefined,
      lower: true,
      strict: false
    });

    const pool = getPool();
    const [insertResult] = await pool.query(
      'INSERT INTO products (title, slug, price, description, images, category_id) VALUES (?, ?, ?, ?, ?, ?)',
      [title, slug, price, description, JSON.stringify(images), categoryId]
    );

    const [rows] = await pool.query(
      'SELECT id, title, slug, price, description, images, category_id, is_deleted, created_at, updated_at FROM products WHERE id = ?',
      [insertResult.insertId]
    );

    res.status(201).send(toProductResponse(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).send({ message: 'title or slug already exists' });
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).send({ message: 'category does not exist' });
    }
    res.status(400).send({ message: error.message });
  }
});

router.put('/:id', async function (req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const fields = [];
    const values = [];

    if (req.body.title !== undefined) {
      fields.push('title = ?');
      values.push(req.body.title);

      fields.push('slug = ?');
      values.push(
        slugify(String(req.body.title), {
          replacement: '-',
          remove: undefined,
          lower: true,
          strict: false
        })
      );
    }

    if (req.body.price !== undefined) {
      const price = Number(req.body.price);
      if (Number.isNaN(price) || price < 0) {
        return res.status(400).send({ message: 'price must be a non-negative number' });
      }
      fields.push('price = ?');
      values.push(price);
    }

    if (req.body.description !== undefined) {
      fields.push('description = ?');
      values.push(req.body.description);
    }

    if (req.body.images !== undefined) {
      if (!Array.isArray(req.body.images)) {
        return res.status(400).send({ message: 'images must be an array' });
      }
      fields.push('images = ?');
      values.push(JSON.stringify(req.body.images));
    }

    if (req.body.category !== undefined || req.body.category_id !== undefined) {
      const categoryId = Number(req.body.category ?? req.body.category_id);
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return res.status(400).send({ message: 'category must be a number' });
      }
      fields.push('category_id = ?');
      values.push(categoryId);
    }

    if (fields.length === 0) {
      return res.status(400).send({ message: 'No data to update' });
    }

    values.push(id);

    const pool = getPool();
    const [updateResult] = await pool.query(
      `UPDATE products SET ${fields.join(', ')} WHERE id = ? AND is_deleted = 0`,
      values
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const [rows] = await pool.query(
      'SELECT id, title, slug, price, description, images, category_id, is_deleted, created_at, updated_at FROM products WHERE id = ?',
      [id]
    );
    res.send(toProductResponse(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).send({ message: 'title or slug already exists' });
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).send({ message: 'category does not exist' });
    }
    res.status(400).send({ message: error.message });
  }
});

router.delete('/:id', async function (req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const pool = getPool();
    const [updateResult] = await pool.query(
      'UPDATE products SET is_deleted = 1 WHERE id = ? AND is_deleted = 0',
      [id]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const [rows] = await pool.query(
      'SELECT id, title, slug, price, description, images, category_id, is_deleted, created_at, updated_at FROM products WHERE id = ?',
      [id]
    );
    res.send(toProductResponse(rows[0]));
  } catch (error) {
    res.status(404).send({ message: error.message });
  }
});

module.exports = router;
