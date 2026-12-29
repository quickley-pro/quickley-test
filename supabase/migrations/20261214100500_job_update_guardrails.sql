import React, { useState } from 'react';
// افترض وجود مكتباتك المعتادة مثل supabase ومكتبات التحقق
// import { supabase } from '../lib/supabase'; 

export default function SignupPage() {
  const [role, setRole] = useState<'customer' | 'technician'>('customer');
  const [step, setStep] = useState<'form' | 'otp' | 'upload' | 'pending'>('form');
  
  // بيانات مشتركة
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // بيانات العميل
  const [city, setCity] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');

  // بيانات الفني
  const [specialty, setSpecialty] = useState('');
  const [email, setEmail] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      alert('كلمات المرور غير متطابقة');
      return;
    }

    if (role === 'customer') {
      // منطق تسجيل العميل: توليد OTP وعرضه على الشاشة مباشرة
      const randomOtp = Math.floor(100000 + Math.random() * 900000).toString();
      setGeneratedOtp(randomOtp);
      // هنا يتم حفظ بيانات العميل مؤقتاً في قاعدة البيانات بحالة غير مفعلة
      setStep('otp');
    } else {
      // منطق تسجيل الفني: إرسال كود التحقق عبر الإيميل
      try {
        // الاستعانة بـ Supabase لإرسال كود التحقق للإيميل
        // const { error } = await supabase.auth.signInWithOtp({ email });
        setStep('otp');
      } catch (error) {
        alert('حدث خطأ في إرسال كود التحقق');
      }
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (role === 'customer') {
      if (enteredOtp === generatedOtp) {
        // تفعيل حساب العميل مباشرة
        alert('تم تفعيل حساب العميل بنجاح!');
        // توجيه للصفحة الرئيسية أو تسجيل الدخول
      } else {
        alert('كود التحقق غير صحيح، الكود المعروض هو: ' + generatedOtp);
      }
    } else {
      // التحقق من كود الإيميل الخاص بالفني عبر Supabase
      // const { data, error } = await supabase.auth.verifyOtp({ email, token: enteredOtp, type: 'signup' });
      // إذا تم التحقق بنجاح ننتقل لخطوة رفع المستندات
      setStep('upload');
    }
  };

  const handleUploadDocs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profilePhoto || !idFront || !idBack) {
      alert('يرجى رفع جميع المستندات المطلوبة');
      return;
    }

    // هنا يتم رفع الصور إلى التخزين (Storage) وحفظ مساراتها في قاعدة البيانات
    // وتحديث حالة الفني لتكون pending_host_approval
    setStep('pending');
  };

  return (
    <div className="p-6 max-w-md mx-auto">
      <h1 className="text-2xl font-bold mb-6">إنشاء حساب جديد</h1>

      {/* اختيار نوع الحساب */}
      <div className="flex gap-4 mb-6">
        <button
          type="button"
          onClick={() => { setRole('customer'); setStep('form'); }}
          className={`flex-1 py-2 rounded-lg ${role === 'customer' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
        >
          عميل
        </button>
        <button
          type="button"
          onClick={() => { setRole('technician'); setStep('form'); }}
          className={`flex-1 py-2 rounded-lg ${role === 'technician' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
        >
          فني
        </button>
      </div>

      {/* الخطوة 1: النموذج الأساسي */}
      {step === 'form' && (
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">الاسم الكامل</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border p-2 rounded"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">رقم الهاتف</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border p-2 rounded"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">كلمة المرور</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border p-2 rounded"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">تأكيد كلمة المرور</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full border p-2 rounded"
            />
          </div>

          {role === 'customer' ? (
            <div>
              <label className="block text-sm font-medium">المحافظة</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full border p-2 rounded"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium">التخصص</label>
                <input
                  type="text"
                  required
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full border p-2 rounded"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">البريد الإلكتروني (لتلقي كود التحقق)</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border p-2 rounded"
                />
              </div>
            </>
          )}

          <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded-lg">
            {role === 'customer' ? 'التالي' : 'إرسال كود التحقق'}
          </button>
        </form>
      )}

      {/* الخطوة 2: التحقق من الـ OTP */}
      {step === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <p className="text-sm text-gray-600">
            {role === 'customer'
              ? `تم إنشاء الكود الخاص بك: ${generatedOtp}`
              : `تم إرسال كود التحقق إلى البريد الإلكتروني: ${email}`}
          </p>

          <div>
            <label className="block text-sm font-medium">أدخل كود التحقق</label>
            <input
              type="text"
              required
              value={enteredOtp}
              onChange={(e) => setEnteredOtp(e.target.value)}
              className="w-full border p-2 rounded"
            />
          </div>

          <button type="submit" className="w-full bg-green-600 text-white py-2 rounded-lg">
            تأكيد والتحقق
          </button>
        </form>
      )}

      {/* الخطوة 3: رفع المستندات (للفني فقط) */}
      {step === 'upload' && (
        <form onSubmit={handleUploadDocs} className="space-y-4">
          <h3>يرجى رفع المستندات المطلوبة لتفعيل الحساب</h3>

          <div>
            <label className="block text-sm font-medium">الصورة الشخصية</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setProfilePhoto(e.target.files?.[0] || null)}
              className="w-full border p-2 rounded"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">صورة البطاقة (الوجه)</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setIdFront(e.target.files?.[0] || null)}
              className="w-full border p-2 rounded"
            />
          </div>

          <div>
            <label className="block text-sm font-medium">صورة البطاقة (الظهر)</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setIdBack(e.target.files?.[0] || null)}
              className="w-full border p-2 rounded"
            />
          </div>

          <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded-lg">
            إرسال للمراجعة
          </button>
        </form>
      )}

      {/* الخطوة 4: حالة الانتظار */}
      {step === 'pending' && (
        <div className="text-center py-8">
          <h2 className="text-xl font-bold text-gray-800 mb-2">تم استلام طلبك</h2>
          <p className="text-gray-600">
            جاري مراجعة البيانات والمستندات من قِبل الإدارة. سيتم تفعيل حسابك فور الموافقة عليه.
          </p>
        </div>
      )}
    </div>
  );
}