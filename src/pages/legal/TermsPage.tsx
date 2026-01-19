import { ArrowLeft, GitMerge } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const TermsPage = () => {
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
                    <h1 className="text-4xl md:text-5xl font-black text-white mb-4">Terms of Service</h1>
                    <p className="text-slate-400 mb-12 text-lg">Last updated: January 2026</p>

                    <div className="prose prose-invert prose-lg max-w-none prose-headings:text-white prose-p:text-slate-300 prose-a:text-blue-400 hover:prose-a:text-blue-300">
                        <section className="mb-12">
                            <p>
                                Welcome to GitGoing. By accessing our website and using our services, you agree to comply with and be bound by the following terms and conditions.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">1. Service Description</h3>
                            <p>
                                GitGoing provides an architectural diagnosis and code review platform that integrates with GitHub. Our service is designed to provide strategic insights and diagnostic reports for software projects.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">2. Intellectual Property</h3>
                            <p>
                                All content, features, and functionality on GitGoing, including but not limited to software, text, and graphics, are the exclusive property of GitGoing and its licensors.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">3. Payments and Billing</h3>
                            <p>
                                All financial transactions are processed through <strong>Lemon Squeezy</strong>, our Merchant of Record. By purchasing our services, you agree to Lemon Squeezy’s terms and conditions.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">4. User Responsibilities</h3>
                            <p>
                                You are responsible for maintaining the confidentiality of your GitHub tokens and account information used to access our services.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">5. Limitation of Liability</h3>
                            <p>
                                GitGoing shall not be liable for any indirect, incidental, or consequential damages resulting from the use or inability to use our services.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">6. Governing Law</h3>
                            <p>
                                These terms are governed by and construed in accordance with international business standards and applicable local laws.
                            </p>
                        </section>
                    </div>
                </div>
            </main>

            <footer className="py-12 border-t border-white/5 bg-slate-950/50">
                <div className="max-w-4xl mx-auto px-6 text-center text-slate-500 text-sm">
                    <p className="mb-2">&copy; 2026 Git Going. All rights reserved.</p>
                    <a href="mailto:Mulgal@soulnest.me" className="hover:text-white transition-colors">Mulgal@soulnest.me</a>
                </div>
            </footer>
        </div>
    );
};

export default TermsPage;
