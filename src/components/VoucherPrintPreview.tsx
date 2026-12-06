import React from 'react';
import { VoucherRecord } from '../types/chibo';
import {
  docSoTienVietNam,
  formatMoneyDot,
  getTemplateMeta,
  parseDateParts,
} from '../utils/vouchers';

interface VoucherPrintPreviewProps {
  voucher: VoucherRecord;
}

export function VoucherPrintPreview({ voucher }: VoucherPrintPreviewProps) {
  const meta = getTemplateMeta(voucher.templateId);
  const { day, month, year } = parseDateParts(voucher.voucherDate);
  const totalAmount = voucher.rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const isCompact = voucher.rows.length > 14;
  const countPadded = String(voucher.rows.length).padStart(2, '0');

  if (voucher.rows.length === 0) {
    return (
      <div className="voucher-a4-sheet mx-auto flex min-h-[360px] w-full max-w-[794px] flex-col items-center justify-center bg-white px-10 py-14 text-center text-neutral-600 shadow-sm ring-1 ring-neutral-200">
        <p className="text-base font-semibold text-neutral-900">
          Danh sách nhận đang trống (0 đồng chí)
        </p>
        <p className="mt-1.5 max-w-md text-sm text-neutral-500">
          Hãy chuyển sang mục &quot;Soạn chứng từ&quot; để chọn từng đảng viên vào danh sách nhận
          hoặc bấm &quot;Thêm tất cả&quot;.
        </p>
      </div>
    );
  }

  if (meta.layout === 'visit_slip') {
    const dateLine = `${voucher.location || 'Tịnh Biên'}, Ngày ${day} tháng ${month} Năm ${year}`;
    return (
      <div
        className="voucher-a4-sheet mx-auto w-full max-w-[794px] bg-white px-10 py-9 text-black shadow-sm ring-1 ring-neutral-200 print:max-w-none print:px-0 print:py-0 print:shadow-none print:ring-0"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        {voucher.rows.map((row, idx) => (
          <div
            key={idx}
            className={`${idx > 0 && idx % 2 === 0 ? 'print:break-before-page' : ''} ${
              idx % 2 === 1 ? 'mt-8 border-t-2 border-black pt-7' : ''
            }`}
          >
            <p className="text-[13px] font-bold">{voucher.branchName}</p>
            <h2 className="mt-3 text-center text-[17px] font-bold uppercase tracking-tight">
              {voucher.title || 'PHIẾU THĂM HỎI ĐẢNG VIÊN'}
            </h2>

            <div className="mx-auto mt-4 max-w-[540px] space-y-1.5 text-[14px] leading-relaxed">
              <p>
                <span>Họ và tên người thăm hỏi: </span>
                <strong className="ml-2 font-bold">
                  {row.visitorName || voucher.rightSignerName || '............................'}
                </strong>
              </p>
              <p>
                <span>Họ và tên người được thăm hỏi: </span>
                <strong className="ml-2 font-bold">
                  {row.name || '............................'}
                </strong>
              </p>
              <p className="font-bold">
                Lý do thăm hỏi: <span className="font-bold">{row.reason || 'Bị bệnh.'}</span>
              </p>
              <p className="font-bold">
                Số tiền:{' '}
                <span className="font-bold">{formatMoneyDot(row.amount)} đồng</span>
              </p>
              <p>
                (Bằng chữ:{' '}
                <span className="italic">{docSoTienVietNam(row.amount, true)}</span>)
              </p>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-6 text-center text-[14px]">
              <div>
                <p className="invisible text-[13px]">.</p>
                <p className="font-bold">{voucher.leftSignerTitle || 'BÍ THƯ CHI BỘ'}</p>
                <p className="mt-16 font-bold">{voucher.leftSignerName}</p>
              </div>
              <div>
                <p className="text-[13px] italic">{dateLine}</p>
                <p className="font-bold">{voucher.rightSignerTitle || 'Người thăm hỏi'}</p>
                <p className="mt-16 font-bold">
                  {row.visitorName || voucher.rightSignerName}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const isSixCol = meta.layout === 'six_col';
  const dateLine = `${voucher.location || 'Chi Lăng'}, ngày ${day} tháng ${month} năm ${year}`;

  return (
    <div
      className="voucher-a4-sheet mx-auto w-full max-w-[794px] bg-white px-10 py-9 text-black shadow-sm ring-1 ring-neutral-200 print:max-w-none print:px-0 print:py-0 print:shadow-none print:ring-0"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {/* Top-left Branch Name */}
      <p className="text-[13px] font-bold underline underline-offset-2">
        {voucher.branchName}
      </p>

      {/* Centered Document Title */}
      <h2
        className={`mx-auto max-w-[640px] text-center font-bold uppercase leading-snug ${
          isCompact ? 'mt-2.5 mb-3 text-[15px]' : 'mt-4 mb-5 text-[16px]'
        }`}
      >
        {voucher.title}
      </h2>

      {/* TT30 Bordered Table */}
      <table
        className={`w-full border-collapse border border-black ${
          isCompact ? 'text-[12px]' : 'text-[13.5px]'
        }`}
      >
        <thead>
          <tr>
            <th className="w-[7%] border border-black px-1.5 py-1.5 text-center font-bold">
              STT
            </th>
            <th
              className={`${
                isSixCol ? 'w-[30%]' : 'w-[24%]'
              } border border-black px-2 py-1.5 text-center font-bold`}
            >
              Họ Và Tên
            </th>
            <th
              className={`${
                isSixCol ? 'w-[16%]' : 'w-[13%]'
              } border border-black px-1.5 py-1.5 text-center font-bold`}
            >
              Chức vụ
            </th>
            {!isSixCol && (
              <th className="w-[17%] border border-black px-1.5 py-1.5 text-center font-bold">
                {voucher.detailColLabel || 'Nội dung chi'}
              </th>
            )}
            <th
              className={`${
                isSixCol ? 'w-[15%]' : 'w-[13%]'
              } border border-black px-1.5 py-1.5 text-center font-bold`}
            >
              {voucher.amountColLabel || 'Số tiền'}
            </th>
            <th
              className={`${
                isSixCol ? 'w-[16%]' : 'w-[12%]'
              } border border-black px-1.5 py-1.5 text-center font-bold`}
            >
              {voucher.txType === 'Thu' ? 'Ký nộp' : 'Ký nhận'}
            </th>
            <th
              className={`${
                isSixCol ? 'w-[16%]' : 'w-[14%]'
              } border border-black px-1.5 py-1.5 text-center font-bold`}
            >
              {isSixCol || voucher.txType === 'Thu' ? 'Ghi Chú' : 'Ghi Chú (hình thức)'}
            </th>
          </tr>
        </thead>
        <tbody>
          {voucher.rows.map((row, idx) => (
            <tr key={idx}>
              <td
                className={`border border-black px-1.5 text-center ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              >
                {idx + 1}
              </td>
              <td
                className={`border border-black px-2 text-left ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              >
                {row.name}
              </td>
              <td
                className={`border border-black px-1.5 text-center ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              >
                {row.role}
              </td>
              {!isSixCol && (
                <td
                  className={`border border-black px-1.5 text-center ${
                    isCompact ? 'py-0.5' : 'py-1.5'
                  }`}
                >
                  {row.reason || ''}
                </td>
              )}
              <td
                className={`border border-black px-1.5 text-center ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              >
                {formatMoneyDot(row.amount)}
              </td>
              <td
                className={`border border-black px-1.5 text-center ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              />
              <td
                className={`border border-black px-1.5 text-center ${
                  isCompact ? 'py-0.5' : 'py-1.5'
                }`}
              >
                {row.note || ''}
              </td>
            </tr>
          ))}

          {/* Total Row */}
          <tr className="font-bold">
            <td
              colSpan={3}
              className={`border border-black px-2 text-center ${
                isCompact ? 'py-1' : 'py-1.5'
              }`}
            >
              Tổng
            </td>
            {!isSixCol && <td className="border border-black px-1.5" />}
            <td
              className={`border border-black px-1.5 text-center ${
                isCompact ? 'py-1' : 'py-1.5'
              }`}
            >
              {formatMoneyDot(totalAmount)}
            </td>
            <td className="border border-black px-1.5" />
            <td className="border border-black px-1.5" />
          </tr>
        </tbody>
      </table>

      {/* Summary in Words */}
      {isSixCol ? (
        <div className="mt-3 text-[13px] leading-relaxed">
          <p className="font-bold">
            Danh sách có {voucher.rows.length} đồng chí nhận hỗ trợ với số tiền{' '}
            {formatMoneyDot(totalAmount)} đồng.
          </p>
          <p className="italic">
            (Số tiền: {docSoTienVietNam(totalAmount, false)})
          </p>
        </div>
      ) : (
        <div className="mt-4 text-[14px] leading-relaxed">
          <p className="font-bold italic">
            {voucher.txType === 'Thu'
              ? `Danh sách có ${countPadded} đồng chí nộp tiền`
              : `Danh sách có ${countPadded} đồng chí nhận hỗ trợ`}
          </p>
          <p className="italic">
            Số tiền: <span className="ml-2">{docSoTienVietNam(totalAmount, true)}.</span>
          </p>
        </div>
      )}

      {/* Two-Column Signature Block */}
      <div
        className={`grid grid-cols-2 gap-6 text-center text-[14px] ${
          isCompact ? 'mt-4' : 'mt-7'
        }`}
      >
        <div>
          <p className="invisible text-[13px]">.</p>
          <p className="font-bold">{voucher.leftSignerTitle}</p>
          <p className={`${isCompact ? 'mt-14' : 'mt-20'} font-bold`}>
            {voucher.leftSignerName}
          </p>
        </div>
        <div>
          <p className="text-[13px] italic">{dateLine}</p>
          <p className="font-bold">{voucher.rightSignerTitle}</p>
          <p className={`${isCompact ? 'mt-14' : 'mt-20'} font-bold`}>
            {voucher.rightSignerName}
          </p>
        </div>
      </div>
    </div>
  );
}
