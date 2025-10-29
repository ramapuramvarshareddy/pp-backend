const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please provide a title'],
    trim: true,
    maxlength: [100, 'Title cannot be more than 100 characters']
  },
  content: {
    type: String,
    required: [true, 'Please provide content'],
    maxlength: [5000, 'Content cannot be more than 5000 characters']
  },
  company: {
    type: String,
    required: [true, 'Please provide company name'],
    trim: true,
    maxlength: [100, 'Company name cannot be more than 100 characters']
  },
  position: {
    type: String,
    required: [true, 'Please provide position applied for'],
    trim: true,
    maxlength: [100, 'Position cannot be more than 100 characters']
  },
  location: {
    type: String,
    trim: true,
    maxlength: [100, 'Location cannot be more than 100 characters'],
    default: ''
  },
  experienceType: {
    type: String,
    enum: ['internship', 'full-time', 'contract', 'other'],
    required: [true, 'Please specify the type of experience']
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    required: [true, 'Please specify difficulty level']
  },
  rounds: [{
    roundName: {
      type: String,
      required: true,
      trim: true,
      maxlength: [50, 'Round name cannot be more than 50 characters']
    },
    description: {
      type: String,
      required: true,
      maxlength: [1000, 'Round description cannot be more than 1000 characters']
    },
    duration: {
      type: String,
      maxlength: [50, 'Duration cannot be more than 50 characters'],
      default: ''
    },
    questions: [{
      type: String,
      maxlength: [500, 'Question cannot be more than 500 characters']
    }],
    tips: [{
      type: String,
      maxlength: [300, 'Tip cannot be more than 300 characters']
    }]
  }],
  outcome: {
    type: String,
    enum: ['selected', 'rejected', 'pending', 'didnt-attend'],
    required: [true, 'Please specify the outcome']
  },
  salary: {
    type: String,
    maxlength: [50, 'Salary information cannot be more than 50 characters'],
    default: ''
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  likes: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    likedAt: {
      type: Date,
      default: Date.now
    }
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    content: {
      type: String,
      required: true,
      maxlength: [500, 'Comment cannot be more than 500 characters']
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  views: {
    type: Number,
    default: 0
  },
  isHighlighted: {
    type: Boolean,
    default: false
  },
  aiScore: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  aiFeedback: {
    type: String,
    default: ''
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: [30, 'Tag cannot be more than 30 characters']
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for better query performance
postSchema.index({ company: 1, position: 1 });
postSchema.index({ author: 1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ isHighlighted: 1 });
postSchema.index({ aiScore: -1 });

// Virtual for likes count
postSchema.virtual('likesCount').get(function() {
  return this.likes.length;
});

// Virtual for comments count
postSchema.virtual('commentsCount').get(function() {
  return this.comments.length;
});

// Ensure virtual fields are serialized
postSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Post', postSchema);
