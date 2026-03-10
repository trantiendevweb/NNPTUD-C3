var express = require('express');
var router = express.Router();
const slugify = require('slugify');
const { getPool } = require('../db/mysql');

function toCategoryResponse(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    image: row.image,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

router.get('/', async function (req, res, next) {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT id, name, slug, description, image, is_deleted, created_at, updated_at FROM categories WHERE is_deleted = 0 ORDER BY id DESC'
    );
    res.send(rows.map(toCategoryResponse));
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
      'SELECT id, name, slug, description, image, is_deleted, created_at, updated_at FROM categories WHERE id = ? AND is_deleted = 0',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    res.send(toCategoryResponse(rows[0]));
  } catch (error) {
    res.status(404).send({ message: error.message });
  }
});

router.post('/', async function (req, res, next) {
  try {
    const name = req.body.name;
    if (!name || !String(name).trim()) {
      return res.status(400).send({ message: 'name is required' });
    }

    const description = req.body.description || '';
    const image = req.body.image || 'https://i.imgur.com/ZANVnHE.jpeg';
    const slug = slugify(String(name), {
      replacement: '-',
      remove: undefined,
      lower: true,
      strict: false
    });

    const pool = getPool();
    const [insertResult] = await pool.query(
      'INSERT INTO categories (name, slug, description, image) VALUES (?, ?, ?, ?)',
      [name, slug, description, image]
    );

    const [rows] = await pool.query(
      'SELECT id, name, slug, description, image, is_deleted, created_at, updated_at FROM categories WHERE id = ?',
      [insertResult.insertId]
    );
    res.status(201).send(toCategoryResponse(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).send({ message: 'name or slug already exists' });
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

    if (req.body.name !== undefined) {
      fields.push('name = ?');
      values.push(req.body.name);

      fields.push('slug = ?');
      values.push(
        slugify(String(req.body.name), {
          replacement: '-',
          remove: undefined,
          lower: true,
          strict: false
        })
      );
    }

    if (req.body.description !== undefined) {
      fields.push('description = ?');
      values.push(req.body.description);
    }

    if (req.body.image !== undefined) {
      fields.push('image = ?');
      values.push(req.body.image);
    }

    if (fields.length === 0) {
      return res.status(400).send({ message: 'No data to update' });
    }

    values.push(id);

    const pool = getPool();
    const [updateResult] = await pool.query(
      `UPDATE categories SET ${fields.join(', ')} WHERE id = ? AND is_deleted = 0`,
      values
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, slug, description, image, is_deleted, created_at, updated_at FROM categories WHERE id = ?',
      [id]
    );
    res.send(toCategoryResponse(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).send({ message: 'name or slug already exists' });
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
      'UPDATE categories SET is_deleted = 1 WHERE id = ? AND is_deleted = 0',
      [id]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).send({ message: 'ID NOT FOUND' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, slug, description, image, is_deleted, created_at, updated_at FROM categories WHERE id = ?',
      [id]
    );
    res.send(toCategoryResponse(rows[0]));
  } catch (error) {
    res.status(404).send({ message: error.message });
  }
});

module.exports = router;
