import { AccountSettingsCards } from '@daveyplate/better-auth-ui'

// Same surfaces as the rest of the app: #030303 page, glass cards, purple accent, Figtree (scope feature 14).
const cardStyles = {
    base: 'bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl text-white',
    footer: 'bg-white/[0.02] border-t border-white/10',
}

const Setting = () => (
    <div className="min-h-screen bg-[#030303] text-white pt-32 pb-20 px-6 font-sans selection:bg-purple-500/30">
        <div className="w-full max-w-2xl mx-auto space-y-10">
            <div>
                <h1 className="text-5xl font-black tracking-tighter mb-4">Account settings</h1>
                <p className="text-gray-400">Manage your name, email, and security preferences.</p>
            </div>
            <AccountSettingsCards classNames={{ card: cardStyles }} />
        </div>
    </div>
)

export default Setting
