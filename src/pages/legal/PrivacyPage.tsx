import { ArrowLeft, GitMerge } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const PrivacyPage = () => {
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
                    <h1 className="text-4xl md:text-5xl font-black text-white mb-4">Privacy Policy</h1>
                    <p className="mt-2 text-slate-400 font-mono">SigDingir@gmail.com</p>
                    <p className="text-slate-400 mb-12 text-lg">Last updated: January 2026</p>

                    <div className="prose prose-invert prose-lg max-w-none prose-headings:text-white prose-p:text-slate-300 prose-a:text-blue-400 hover:prose-a:text-blue-300">
                        <section className="mb-12">
                            <p>
                                At GitGoing, your privacy is our priority. This policy outlines how we handle information.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">1. Data Collection and Usage</h3>
                            <p>
                                GitGoing is designed with a <strong>"Client-Side First"</strong> philosophy. We do not store your GitHub Personal Access Tokens (PAT) or your private source code on our servers. All diagnostic processing is performed locally in your browser or through direct, encrypted communication with the GitHub API.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">2. Cookies and Tracking</h3>
                            <p>
                                We use essential cookies to maintain your session and improve user experience. We do not sell your personal data to third parties.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">3. Third-Party Services</h3>
                            <p>
                                We use <strong>Lemon Squeezy</strong> to handle payments. They collect and process your payment information according to their own privacy policy.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">4. Data Security</h3>
                            <p>
                                We implement industry-standard security measures to protect any metadata used for service improvement. However, since your primary project data remains on your GitHub, you retain full control over your intellectual property.
                            </p>
                        </section>

                        <section className="mb-10">
                            <h3 className="text-2xl font-bold mb-4 text-white">5. Contact Us</h3>
                            <p>
                                For any privacy-related inquiries, please contact us at our official support email.
                            </p>
                        </section>
                    </div>
                </div>
            </main>

            <footer className="py-12 border-t border-white/5 bg-slate-950/50">
                <div className="max-w-4xl mx-auto px-6 text-center text-slate-500 text-sm">
                    <p className="mb-2">&copy; 2026 Git Going.</p>
                    <p>Last updated: January 2, 2025</p>
                    <p>For privacy concerns, please contact: <a href="mailto:SigDingir@gmail.com" className="text-blue-400 hover:text-blue-300">SigDingir@gmail.com</a></p>
                </div>
            </footer>
        </div>
    );
};

export default PrivacyPage;
