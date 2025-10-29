const express = require('express');
const User = require('../models/User');
const Post = require('../models/Post');

const router = express.Router();

// @route   GET /api/stats/overview
// @desc    Get platform overview statistics
// @access  Public
router.get('/overview', async (req, res) => {
  try {
    // Get total number of registered users (excluding admins)
    const totalUsers = await User.countDocuments({ 
      role: { $ne: 'admin' },
      isActive: { $ne: false }
    });

    // Get total number of experiences shared (active posts only)
    const totalExperiences = await Post.countDocuments({ 
      isActive: true 
    });

    // Get total number of users who have been placed (have posts with 'selected' outcome)
    const placedUsers = await Post.aggregate([
      {
        $match: { 
          outcome: 'selected',
          isActive: true
        }
      },
      {
        $group: {
          _id: '$author',
          count: { $sum: 1 }
        }
      },
      {
        $count: 'uniqueUsers'
      }
    ]);

    // Alternative calculation: Get users who have at least one successful placement
    const successfulUsers = await Post.distinct('author', {
      outcome: 'selected',
      isActive: true
    });

    // Calculate success rate using the more accurate method
    const uniquePlacedUsers = successfulUsers.length;
    const successRate = totalUsers > 0 ? Math.round((uniquePlacedUsers / totalUsers) * 100) : 0;

    // Get total number of unique companies
    const uniqueCompanies = await Post.distinct('company', { 
      isActive: true 
    });

    // Get total likes across all posts
    const totalLikes = await Post.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $project: {
          likesCount: { $size: '$likes' }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$likesCount' }
        }
      }
    ]);

    // Get total comments across all posts
    const totalComments = await Post.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $project: {
          commentsCount: { $size: '$comments' }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$commentsCount' }
        }
      }
    ]);

    // Get total views across all posts
    const totalViews = await Post.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$views' }
        }
      }
    ]);

    // Get recent activity (posts created in last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentPosts = await Post.countDocuments({
      createdAt: { $gte: thirtyDaysAgo },
      isActive: true
    });

    // Get trending companies (most posts in last 30 days)
    const trendingCompanies = await Post.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo },
          isActive: true
        }
      },
      {
        $group: {
          _id: '$company',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 10
      }
    ]);

    // Format the response
    const stats = {
      totalUsers: totalUsers,
      totalExperiences: totalExperiences,
      successRate: successRate,
      uniqueCompanies: uniqueCompanies.length,
      totalLikes: totalLikes.length > 0 ? totalLikes[0].total : 0,
      totalComments: totalComments.length > 0 ? totalComments[0].total : 0,
      totalViews: totalViews.length > 0 ? totalViews[0].total : 0,
      recentPosts: recentPosts,
      trendingCompanies: trendingCompanies,
      lastUpdated: new Date()
    };

    res.json({
      success: true,
      stats
    });

  } catch (error) {
    console.error('Error fetching overview stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

// @route   GET /api/stats/trending
// @desc    Get trending companies and analytics
// @access  Public
router.get('/trending', async (req, res) => {
  try {
    // Get trending companies (most posts in last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const trendingCompanies = await Post.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo },
          isActive: true
        }
      },
      {
        $group: {
          _id: '$company',
          count: { $sum: 1 },
          avgDifficulty: { $avg: { $cond: [
            { $eq: ['$difficulty', 'easy'] }, 1,
            { $cond: [{ $eq: ['$difficulty', 'medium'] }, 2, 3] }
          ]}},
          successRate: {
            $avg: { $cond: [{ $eq: ['$outcome', 'selected'] }, 100, 0] }
          }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 20
      }
    ]);

    // Get most popular positions
    const popularPositions = await Post.aggregate([
      {
        $match: { isActive: true }
      },
      {
        $group: {
          _id: '$position',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 10
      }
    ]);

    res.json({
      success: true,
      trendingCompanies,
      popularPositions
    });

  } catch (error) {
    console.error('Error fetching trending stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching trending statistics',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

module.exports = router;
