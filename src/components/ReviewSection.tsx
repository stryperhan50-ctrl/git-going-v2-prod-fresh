import { useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { MessageSquare, Star, Send, User } from 'lucide-react';

interface Review {
    id: string;
    nickname: string;
    content: string;
    rating: number;
    created_at: string;
}

const DUMMY_REVIEWS: Review[] = [
    {
        id: 'dummy-1',
        nickname: 'Alex Mitchell',
        content: 'Git Going saved our team hours of manual conflict resolution. The AI analysis is spot on!',
        rating: 5,
        created_at: new Date(Date.now() - 3600000 * 2).toISOString()
    },
    {
        id: 'dummy-2',
        nickname: 'Sarah Chen',
        content: 'The "Stop fixing, Start shipping" motto is real. Highly recommended for fast-paced dev teams.',
        rating: 5,
        created_at: new Date(Date.now() - 3600000 * 5).toISOString()
    },
    {
        id: 'dummy-3',
        nickname: 'Jordan Blake',
        content: 'Clean UI and powerful logic mismatch detection. A must-have tool for 2026 development.',
        rating: 4,
        created_at: new Date(Date.now() - 86400000 * 1).toISOString()
    }
];

const ReviewSection = () => {
    const [reviews, setReviews] = useState<Review[]>(DUMMY_REVIEWS);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [nickname, setNickname] = useState('');
    const [content, setContent] = useState('');
    const [rating, setRating] = useState(5);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    // 후기 목록 불러오기
    const fetchReviews = async () => {
        if (!isSupabaseConfigured() || !supabase) {
            setLoading(false);
            return;
        }

        try {
            const { data, error } = await supabase
                .from('reviews')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(10);

            if (error) throw error;
            setReviews([...(data || []), ...DUMMY_REVIEWS]);
        } catch (err) {
            console.error('후기 불러오기 실패:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReviews();
    }, []);

    // 후기 작성
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!nickname.trim() || !content.trim()) {
            setError('Please enter both nickname and review content.');
            return;
        }

        if (!isSupabaseConfigured() || !supabase) {
            setError('Server connection is not available.');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            const { error } = await supabase.from('reviews').insert({
                nickname: nickname.trim(),
                content: content.trim(),
                rating
            });

            if (error) throw error;

            setSuccess(true);
            setNickname('');
            setContent('');
            setRating(5);
            await fetchReviews();

            setTimeout(() => setSuccess(false), 3000);
        } catch (err) {
            console.error('Failed to submit review:', err);
            setError('Failed to submit review. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    // 별점 렌더링
    const renderStars = (count: number, interactive = false) => {
        return (
            <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        type="button"
                        disabled={!interactive}
                        onClick={() => interactive && setRating(star)}
                        className={`transition ${interactive ? 'cursor-pointer hover:scale-110' : 'cursor-default'}`}
                    >
                        <Star
                            className={`w-5 h-5 ${star <= count ? 'text-yellow-400 fill-yellow-400' : 'text-slate-600'}`}
                        />
                    </button>
                ))}
            </div>
        );
    };

    // 상대 시간 포맷
    const formatRelativeTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} mins ago`;
        if (diffHours < 24) return `${diffHours} hours ago`;
        if (diffDays < 7) return `${diffDays} days ago`;
        return date.toLocaleDateString('en-US');
    };

    return (
        <section id="reviews" className="py-20 bg-slate-900/50 notranslate" translate="no">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* 헤더 */}
                <div className="text-center mb-12">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/30 mb-4">
                        <MessageSquare className="w-4 h-4 text-green-400" />
                        <span className="text-sm font-semibold text-green-400"><span>User Reviews</span></span>
                    </div>
                    <h2 className="text-3xl font-bold text-white mb-4">
                        <span>What Developers are Saying</span>
                    </h2>
                    <p className="text-slate-400">
                        <span>Check out real feedback from our community</span>
                    </p>
                </div>

                <div className="grid lg:grid-cols-2 gap-8">
                    {/* 후기 목록 */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                            <MessageSquare className="w-5 h-5 text-blue-400" />
                            <span>Recent Reviews</span>
                        </h3>

                        {loading ? (
                            <div className="text-center py-8 text-slate-500">
                                <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2"></div>
                                <span>Loading reviews...</span>
                            </div>
                        ) : reviews.length === 0 ? (
                            <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-slate-700">
                                <MessageSquare className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                                <p className="text-slate-500"><span>No reviews yet.</span></p>
                                <p className="text-slate-600 text-sm mt-1"><span>Be the first to leave a review!</span></p>
                            </div>
                        ) : (
                            <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin">
                                {reviews.map((review) => (
                                    <div
                                        key={review.id}
                                        className="p-5 bg-slate-800/50 rounded-xl border border-slate-700 hover:border-slate-600 transition"
                                    >
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                                                    <User className="w-4 h-4 text-white" />
                                                </div>
                                                <span className="font-medium text-white">{review.nickname}</span>
                                            </div>
                                            {renderStars(review.rating)}
                                        </div>
                                        <p className="text-slate-300 leading-relaxed mb-2"><span>{review.content}</span></p>
                                        <p className="text-xs text-slate-500"><span>{formatRelativeTime(review.created_at)}</span></p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 후기 작성 폼 */}
                    <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-6">
                        <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                            <Send className="w-5 h-5 text-green-400" />
                            <span>Submit a Review</span>
                        </h3>

                        {!isSupabaseConfigured() ? (
                            <div className="text-center py-8 text-slate-500">
                                <p>⚠️ Writing reviews is not available in offline mode.</p>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                {/* 닉네임 */}
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        <span>Nickname</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={nickname}
                                        onChange={(e) => setNickname(e.target.value)}
                                        placeholder="Enter your nickname"
                                        maxLength={20}
                                        className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                                    />
                                </div>

                                {/* 별점 */}
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        <span>Rating</span>
                                    </label>
                                    <div className="flex items-center gap-3">
                                        {renderStars(rating, true)}
                                        <span className="text-slate-400 text-sm"><span>({rating}/5)</span></span>
                                    </div>
                                </div>

                                {/* 후기 내용 */}
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        <span>Review Content</span>
                                    </label>
                                    <textarea
                                        value={content}
                                        onChange={(e) => setContent(e.target.value)}
                                        placeholder="Share your experience with Git Going!"
                                        rows={4}
                                        maxLength={500}
                                        className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition resize-none"
                                    />
                                    <p className="text-xs text-slate-500 mt-1 text-right"><span>{content.length}/500</span></p>
                                </div>

                                {/* 에러/성공 메시지 */}
                                {error ? (
                                    <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                                        <span>{error}</span>
                                    </div>
                                ) : null}
                                {success ? (
                                    <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm">
                                        <span>✅ Review submitted successfully!</span>
                                    </div>
                                ) : null}

                                {/* 제출 버튼 */}
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full py-3 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-bold rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {submitting ? (
                                        <>
                                            <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full"></div>
                                            <span>Submitting...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-5 h-5" />
                                            <span>Submit Review</span>
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default ReviewSection;
