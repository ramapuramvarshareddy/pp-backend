const OpenAI = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const analyzePostContent = async (postContent, company, position) => {
  try {
    const prompt = `
    Analyze the following interview experience post and provide a quality score and feedback:

    Company: ${company}
    Position: ${position}
    Content: ${postContent}

    Please evaluate this post based on the following criteria:
    1. Uniqueness and originality of experience (0-25 points)
    2. Detailed technical information provided (0-25 points)
    3. Helpful tips and insights for future candidates (0-25 points)
    4. Clarity and structure of information (0-25 points)

    Respond with a JSON object containing:
    - score: A number from 0-100
    - feedback: A brief explanation of the score and what makes this post valuable or areas for improvement
    - isHighlighted: A boolean indicating if this post should be highlighted as particularly useful (score >= 75)

    Example response format:
    {
      "score": 85,
      "feedback": "This post provides excellent technical details about the interview process, includes specific questions asked, and offers valuable tips. The structure is clear and the information is unique.",
      "isHighlighted": true
    }
    `;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: "You are an expert at analyzing interview experience posts. Provide objective, helpful feedback to help students share better experiences."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 300
    });

    const response = completion.choices[0].message.content;
    
    try {
      return JSON.parse(response);
    } catch (parseError) {
      console.error('Error parsing AI response:', parseError);
      return {
        score: 50,
        feedback: 'Unable to analyze content at this time.',
        isHighlighted: false
      };
    }
  } catch (error) {
    console.error('AI service error:', error);
    return {
      score: 50,
      feedback: 'AI analysis temporarily unavailable.',
      isHighlighted: false
    };
  }
};

const generatePostTags = async (postContent, company, position) => {
  try {
    const prompt = `
    Generate relevant tags for this interview experience post:

    Company: ${company}
    Position: ${position}
    Content: ${postContent.substring(0, 1000)}...

    Generate 3-5 relevant tags that would help other students find this post. Tags should be:
    - Technical skills mentioned
    - Interview types (e.g., "coding", "system-design", "behavioral")
    - Company size or type (e.g., "startup", "FAANG", "fintech")
    - Experience level (e.g., "entry-level", "senior", "intern")

    Return only the tags as a comma-separated list, nothing else.
    `;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: "You are an expert at categorizing interview experiences. Generate relevant, helpful tags."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.5,
      max_tokens: 100
    });

    const response = completion.choices[0].message.content;
    return response.split(',').map(tag => tag.trim().toLowerCase()).filter(tag => tag.length > 0);
  } catch (error) {
    console.error('AI tag generation error:', error);
    return [];
  }
};

module.exports = {
  analyzePostContent,
  generatePostTags
};
