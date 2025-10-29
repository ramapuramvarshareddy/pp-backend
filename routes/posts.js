const express = require('express');
const { body, validationResult } = require('express-validator');
const Post = require('../models/Post');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { analyzePostContent, generatePostTags } = require('../services/aiService');

const router = express.Router();

// @route   GET /api/posts/search
// @desc    Search posts by text content
// @access  Public
router.get('/search', async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ 
        message: 'Search query must be at least 2 characters',
        posts: [],
        pagination: {
          current: 1,
          pages: 0,
          total: 0,
          hasNext: false,
          hasPrev: false
        }
      });
    }

    const searchQuery = q.trim();
    const searchRegex = new RegExp(searchQuery, 'i');

    // Build search filter
    const filter = {
      isActive: true,
      $or: [
        { title: searchRegex },
        { content: searchRegex },
        { tags: { $in: [searchRegex] } },
        { company: searchRegex },
        { position: searchRegex }
      ]
    };

    const posts = await Post.find(filter)
      .populate('author', 'name profilePicture college branch')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Post.countDocuments(filter);

    res.json({
      posts,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      },
      searchQuery: q
    });
  } catch (error) {
    console.error('Search posts error:', error);
    res.status(500).json({ message: 'Server error during search' });
  }
});

// @route   GET /api/posts
// @desc    Get all posts with pagination and filtering
// @access  Public
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;


    // Build filter object
    const filter = { isActive: true };
    
    // Text search across title, content, and tags
    if (req.query.q && req.query.q.trim()) {
      const searchQuery = req.query.q.trim();
      const searchRegex = new RegExp(searchQuery, 'i');
      
      filter.$or = [
        { title: searchRegex },
        { content: searchRegex },
        { tags: { $in: [searchRegex] } },
        { company: searchRegex },
        { position: searchRegex }
      ];
    }
    
    // Specific field filters
    if (req.query.company) {
      filter.company = new RegExp(req.query.company, 'i');
    }
    if (req.query.position) {
      filter.position = new RegExp(req.query.position, 'i');
    }
    if (req.query.difficulty) {
      filter.difficulty = req.query.difficulty;
    }
    if (req.query.experienceType) {
      filter.experienceType = req.query.experienceType;
    }
    if (req.query.outcome) {
      filter.outcome = req.query.outcome;
    }
    if (req.query.tags) {
      filter.tags = { $in: req.query.tags.split(',') };
    }

    // Sort options
    let sort = { createdAt: -1 };
    if (req.query.sort === 'popular') {
      sort = { likesCount: -1, createdAt: -1 };
    } else if (req.query.sort === 'ai-score') {
      sort = { aiScore: -1, createdAt: -1 };
    }

    const posts = await Post.find(filter)
      .populate('author', 'name profilePicture college branch')
      .sort(sort)
      .skip(skip)
      .limit(limit);

    const total = await Post.countDocuments(filter);

    res.json({
      posts,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/posts/featured
// @desc    Get featured/highlighted posts
// @access  Public
router.get('/featured', async (req, res) => {
  try {
    const posts = await Post.find({ 
      isActive: true, 
      isHighlighted: true 
    })
      .populate('author', 'name profilePicture college branch')
      .sort({ aiScore: -1, createdAt: -1 })
      .limit(6);

    res.json({ posts });
  } catch (error) {
    console.error('Get featured posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/posts/:id
// @desc    Get single post by ID
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'name profilePicture college branch')
      .populate('comments.user', 'name profilePicture');

    if (!post || !post.isActive) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Increment view count
    post.views += 1;
    await post.save();

    res.json({ post });
  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/posts
// @desc    Create new post
// @access  Private
router.post('/', [
  auth,
  body('title').trim().isLength({ min: 10, max: 100 }).withMessage('Title must be between 10 and 100 characters'),
  body('content').isLength({ min: 100, max: 5000 }).withMessage('Content must be between 100 and 5000 characters'),
  body('company').trim().isLength({ min: 2, max: 100 }).withMessage('Company name must be between 2 and 100 characters'),
  body('position').trim().isLength({ min: 2, max: 100 }).withMessage('Position must be between 2 and 100 characters'),
  body('experienceType').isIn(['internship', 'full-time', 'contract', 'other']).withMessage('Invalid experience type'),
  body('difficulty').isIn(['easy', 'medium', 'hard']).withMessage('Invalid difficulty level'),
  body('outcome').isIn(['selected', 'rejected', 'pending', 'didnt-attend']).withMessage('Invalid outcome'),
  body('rounds').isArray({ min: 1 }).withMessage('At least one round is required'),
  body('rounds.*.roundName').trim().isLength({ min: 1, max: 50 }).withMessage('Round name is required'),
  body('rounds.*.description').isLength({ min: 10, max: 1000 }).withMessage('Round description must be between 10 and 1000 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const {
      title,
      content,
      company,
      position,
      location,
      experienceType,
      difficulty,
      rounds,
      outcome,
      salary
    } = req.body;

    // Create post
    const post = new Post({
      title,
      content,
      company,
      position,
      location,
      experienceType,
      difficulty,
      rounds,
      outcome,
      salary,
      author: req.user.id
    });

    // AI Analysis (async, don't wait)
    analyzePostContent(content, company, position).then(async (analysis) => {
      post.aiScore = analysis.score;
      post.aiFeedback = analysis.feedback;
      post.isHighlighted = analysis.isHighlighted;
      await post.save();
    }).catch(console.error);

    // Generate tags (async, don't wait)
    generatePostTags(content, company, position).then(async (tags) => {
      post.tags = tags;
      await post.save();
    }).catch(console.error);

    await post.save();

    // Update user's posts count
    await User.findByIdAndUpdate(req.user.id, { $inc: { postsCount: 1 } });

    // Populate author info
    await post.populate('author', 'name profilePicture college branch');

    res.status(201).json({
      message: 'Post created successfully',
      post
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ message: 'Server error during post creation' });
  }
});

// @route   PUT /api/posts/:id
// @desc    Update post
// @access  Private
router.put('/:id', [
  auth,
  body('title').optional().trim().isLength({ min: 10, max: 100 }).withMessage('Title must be between 10 and 100 characters'),
  body('content').optional().isLength({ min: 100, max: 5000 }).withMessage('Content must be between 100 and 5000 characters'),
  body('company').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Company name must be between 2 and 100 characters'),
  body('position').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Position must be between 2 and 100 characters'),
  body('experienceType').optional().isIn(['internship', 'full-time', 'contract', 'other']).withMessage('Invalid experience type'),
  body('difficulty').optional().isIn(['easy', 'medium', 'hard']).withMessage('Invalid difficulty level'),
  body('outcome').optional().isIn(['selected', 'rejected', 'pending', 'didnt-attend']).withMessage('Invalid outcome')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user is the author
    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to update this post' });
    }

    // Update post
    const updateFields = {};
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        updateFields[key] = req.body[key];
      }
    });

    const updatedPost = await Post.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    ).populate('author', 'name profilePicture college branch');

    // Re-analyze with AI if content changed
    if (req.body.content || req.body.company || req.body.position) {
      analyzePostContent(
        updatedPost.content, 
        updatedPost.company, 
        updatedPost.position
      ).then(async (analysis) => {
        updatedPost.aiScore = analysis.score;
        updatedPost.aiFeedback = analysis.feedback;
        updatedPost.isHighlighted = analysis.isHighlighted;
        await updatedPost.save();
      }).catch(console.error);
    }

    res.json({
      message: 'Post updated successfully',
      post: updatedPost
    });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ message: 'Server error during post update' });
  }
});

// @route   DELETE /api/posts/:id
// @desc    Delete post
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user is the author
    if (post.author.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to delete this post' });
    }

    // Soft delete
    post.isActive = false;
    await post.save();

    // Update user's posts count
    await User.findByIdAndUpdate(req.user.id, { $inc: { postsCount: -1 } });

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ message: 'Server error during post deletion' });
  }
});

// @route   POST /api/posts/:id/like
// @desc    Like/unlike a post
// @access  Private
router.post('/:id/like', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const existingLike = post.likes.find(
      like => like.user.toString() === req.user.id
    );

    if (existingLike) {
      // Unlike
      post.likes = post.likes.filter(
        like => like.user.toString() !== req.user.id
      );
      
      // Update author's likes received
      await User.findByIdAndUpdate(post.author, { $inc: { likesReceived: -1 } });
    } else {
      // Like
      post.likes.push({ user: req.user.id });
      
      // Update author's likes received
      await User.findByIdAndUpdate(post.author, { $inc: { likesReceived: 1 } });
    }

    await post.save();

    res.json({
      message: existingLike ? 'Post unliked' : 'Post liked',
      likesCount: post.likes.length,
      isLiked: !existingLike
    });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/posts/:id/comments
// @desc    Add comment to post
// @access  Private
router.post('/:id/comments', [
  auth,
  body('content').trim().isLength({ min: 1, max: 500 }).withMessage('Comment must be between 1 and 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const comment = {
      user: req.user.id,
      content: req.body.content
    };

    post.comments.push(comment);
    await post.save();

    // Update author's comments count
    await User.findByIdAndUpdate(post.author, { $inc: { commentsCount: 1 } });

    // Populate comment user info
    await post.populate('comments.user', 'name profilePicture');

    const newComment = post.comments[post.comments.length - 1];

    res.status(201).json({
      message: 'Comment added successfully',
      comment: newComment
    });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/posts/:id/comments/:commentId
// @desc    Delete comment
// @access  Private
router.delete('/:id/comments/:commentId', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post || !post.isActive) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const comment = post.comments.id(req.params.commentId);

    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    // Check if user is the comment author
    if (comment.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to delete this comment' });
    }

    comment.remove();
    await post.save();

    // Update author's comments count
    await User.findByIdAndUpdate(post.author, { $inc: { commentsCount: -1 } });

    res.json({ message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;


