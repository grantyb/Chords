import { useState, useEffect, useRef } from "react";
import { useRouter } from "@tanstack/react-router";
import { signOut, updateAccount } from "../lib/api";
import { protectedLayout } from "../routes/_protected";
import type { AuthUser } from "../types";

type ModalView = null | "email" | "password";

export function AccountMenu() {
	const router = useRouter();
	const { user } = protectedLayout.useRouteContext() as { user: AuthUser };
	const [menuOpen, setMenuOpen] = useState(false);
	const [modal, setModal] = useState<ModalView>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!menuOpen) return;
		const handleClick = (e: MouseEvent) => {
			if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
				setMenuOpen(false);
			}
		};
		document.addEventListener("mousedown", handleClick);
		return () => document.removeEventListener("mousedown", handleClick);
	}, [menuOpen]);

	const handleSignOut = async () => {
		setMenuOpen(false);
		await signOut();
		router.navigate({ to: "/signin" });
	};

	return (
		<div className="account-menu" ref={menuRef}>
			<button className="avatar-btn" onClick={() => setMenuOpen(!menuOpen)}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
					<circle cx="12" cy="12" r="11" />
					<circle cx="12" cy="10" r="3.5" />
					<path d="M5.5 20.5a7.5 7.5 0 0 1 13 0" />
				</svg>
			</button>

			{menuOpen && (
				<div className="account-dropdown">
					<div className="account-dropdown-email"><strong>{user.email}</strong></div>
					<button className="account-dropdown-item" onClick={() => { setMenuOpen(false); setModal("email"); }}>
						Change email…
					</button>
					<button className="account-dropdown-item" onClick={() => { setMenuOpen(false); setModal("password"); }}>
						Change password…
					</button>
					<button className="account-dropdown-item account-dropdown-signout" onClick={handleSignOut}>
						Sign out
					</button>
				</div>
			)}

			{modal === "email" && <EmailModal user={user} onClose={() => setModal(null)} />}
			{modal === "password" && <PasswordModal onClose={() => setModal(null)} />}
		</div>
	);
}

function EmailModal({ user, onClose }: { user: AuthUser; onClose: () => void }) {
	const router = useRouter();
	const [email, setEmail] = useState(user.email);
	const [msg, setMsg] = useState("");

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setMsg("");
		try {
			await updateAccount({ email });
			setMsg("Email updated");
			await router.invalidate();
		} catch (err) {
			setMsg(err instanceof Error ? err.message : "Update failed");
		}
	};

	return (
		<div className="modal-backdrop">
			<div className="modal">
				<div className="modal-header">
					<h2 className="modal-title">Change email</h2>
					<button className="modal-close" onClick={onClose}>&times;</button>
				</div>
				<div className="modal-body">
					<form className="auth-form" onSubmit={handleSubmit}>
						{msg && <p className="auth-error">{msg}</p>}
						<label className="auth-field">
							<span className="auth-label">Email address</span>
							<input
								className="auth-input"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								required
								autoFocus
							/>
						</label>
						<button className="auth-button" type="submit">Update email</button>
					</form>
				</div>
			</div>
		</div>
	);
}

function PasswordModal({ onClose }: { onClose: () => void }) {
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [msg, setMsg] = useState("");

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setMsg("");
		if (newPassword !== confirmPassword) {
			setMsg("Passwords do not match");
			return;
		}
		try {
			await updateAccount({ currentPassword, newPassword });
			setMsg("Password updated");
			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
		} catch (err) {
			setMsg(err instanceof Error ? err.message : "Update failed");
		}
	};

	return (
		<div className="modal-backdrop">
			<div className="modal">
				<div className="modal-header">
					<h2 className="modal-title">Change password</h2>
					<button className="modal-close" onClick={onClose}>&times;</button>
				</div>
				<div className="modal-body">
					<form className="auth-form" onSubmit={handleSubmit}>
						{msg && <p className="auth-error">{msg}</p>}
						<label className="auth-field">
							<span className="auth-label">Current password</span>
							<input
								className="auth-input"
								type="password"
								value={currentPassword}
								onChange={(e) => setCurrentPassword(e.target.value)}
								required
								autoFocus
							/>
						</label>
						<label className="auth-field">
							<span className="auth-label">New password</span>
							<input
								className="auth-input"
								type="password"
								value={newPassword}
								onChange={(e) => setNewPassword(e.target.value)}
								minLength={8}
								required
							/>
						</label>
						<label className="auth-field">
							<span className="auth-label">Confirm new password</span>
							<input
								className="auth-input"
								type="password"
								value={confirmPassword}
								onChange={(e) => setConfirmPassword(e.target.value)}
								minLength={8}
								required
							/>
						</label>
						<button className="auth-button" type="submit">Change password</button>
					</form>
				</div>
			</div>
		</div>
	);
}
