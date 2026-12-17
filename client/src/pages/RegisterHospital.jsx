import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function RegisterHospital() {
  const { registerHospital, loading, error } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    hospitalName: "",
    location: "",
    contact: "",
    adminName: "",
    username: "",
    password: "",
    email: "",
    phone: "",
  });

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await registerHospital(form);
    if (ok) navigate("/dashboard");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-teal-600 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <div className="text-3xl font-bold text-white">FedHealth</div>
          <div className="text-brand-100 text-sm mt-1">Join the federated learning network</div>
        </div>
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl p-8 space-y-4">
          <h1 className="text-xl font-semibold text-slate-800">Register your hospital</h1>
          <p className="text-sm text-slate-500">
            This creates a new participating hospital and its first hospital-administrator account. Only your
            hospital's own trained model updates will ever be shared with the federated server — raw patient data
            always stays here.
          </p>
          {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-3 py-2">{error}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-600 mb-1">Hospital name</label>
              <input className="input-field" value={form.hospitalName} onChange={update("hospitalName")} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Location</label>
              <input className="input-field" value={form.location} onChange={update("location")} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Contact</label>
              <input className="input-field" value={form.contact} onChange={update("contact")} />
            </div>
          </div>

          <hr className="my-2" />

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-600 mb-1">Administrator name</label>
              <input className="input-field" value={form.adminName} onChange={update("adminName")} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Username</label>
              <input className="input-field" value={form.username} onChange={update("username")} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Password</label>
              <input
                type="password"
                className="input-field"
                value={form.password}
                onChange={update("password")}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Email</label>
              <input className="input-field" value={form.email} onChange={update("email")} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Phone</label>
              <input className="input-field" value={form.phone} onChange={update("phone")} />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Registering..." : "Register hospital"}
          </button>
          <p className="text-sm text-center text-slate-500">
            Already registered?{" "}
            <Link to="/login" className="text-brand-600 font-medium">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
