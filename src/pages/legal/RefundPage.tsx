import { ArrowLeft, GitMerge } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const RefundPage = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-[#020617] text-slate-200 selection:bg-blue-500/30 font-outfit">
            <nav className="fixed w-full z-50 py-5 bg-slate-950/80 backdrop-blur-xl border-b border-white/5">
                <div className="max-w-4xl mx-auto px-6 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 cursor-pointer group" onClick={() => navigate('/')}>
                        <div className="bg-gradient-to-tr from-blue-600 to-emerald-500 p-1.5 rounded-lg">
                            <GitMerge className="text-white w-5 h-5" />
                        </div>
                        <span className="text-xl font-black tracking-tighter text-white">Git Going</span>
                    </div>
                    <button
                        onClick={() => navigate('/')}
                        className="text-sm font-medium text-slate-400 hover:text-white flex items-center gap-2 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Home
                    </button>
                </div>
            </nav>

            <main className="pt-32 pb-24 px-6">
                <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl md:text-5xl font-black text-white mb-4">Refund Policy</h1>
                    <p className="text-slate-400 mb-12 text-lg">Last updated: January 2026</p>

                    <div className="prose prose-invert prose-lg max-w-none prose-headings:text-white prose-p:text-slate-300 prose-a:text-blue-400 hover:prose-a:text-blue-300">
                        <section className="mb-12">
                            <p>
                                Thank you for choosing GitGoing.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">1. Digital Products</h3>
                            <p>
                                Due to the digital nature of our services (software access, diagnostic reports, and digital downloads), all sales are generally final. Once access to the service has been granted or a digital product has been downloaded, we do not typically offer refunds.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">2. Refund Eligibility</h3>
                            <p>
                                We may consider refund requests on a case-by-case basis under the following circumstances:
                            </p>
                            <ul className="list-disc pl-5 space-y-2 text-slate-300">
                                <li>Technical issues that prevent the user from accessing the service, which cannot be resolved by our support team.</li>
                                <li>Duplicate purchases made by mistake.</li>
                            </ul>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">3. Processing Refunds</h3>
                            <p>
                                Refund requests must be submitted within 14 days of purchase. Approved refunds will be processed via <strong>Lemon Squeezy</strong> to your original payment method.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">4. Contact</h3>
                            <p>
                                To request a refund or for any billing questions, please contact our support team with your order details.
                            </p>
                        </section>
                    </div>
                </div>
            </main>

            <footer className="py-12 border-t border-white/5 bg-slate-950/50">
                <div className="max-w-4xl mx-auto px-6 text-center text-slate-500 text-sm">
                    <p className="mb-2">&copy; 2026 Git Going.</p>
                    <p>Last updated: January 2, 2025</p>
                    <p>For any refund requests, please contact: <a href="mailto:SigDingir@gmail.com" className="text-blue-400 hover:text-blue-300">SigDingir@gmail.com</a></p>
                </div>
            </footer>
        </div>
    );
};

export default RefundPage;
