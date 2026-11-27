import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { ChartConfiguration } from 'chart.js';
import type { AdminAnalyticsData } from '../types';

interface AdminAnalyticsChartsProps {
  data: AdminAnalyticsData;
}

function ChartCard({
  title,
  subtitle,
  config,
  heightClass = 'h-[260px]',
}: {
  title: string;
  subtitle: string;
  config: ChartConfiguration;
  heightClass?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const chart = new Chart(canvas, config);
    return () => {
      chart.destroy();
    };
  }, [config]);

  return (
    <div className="bg-white border border-[#D9D4CB] rounded-lg p-6">
      <h3 className="font-serif text-[20px] text-[#172238]">{title}</h3>
      <p className="text-[12px] text-[#77736F] mt-0.5">{subtitle}</p>
      <div className={`mt-5 relative ${heightClass}`}>
        <canvas ref={canvasRef} aria-label={title} role="img" />
      </div>
    </div>
  );
}

const COMMON_FONT = {
  family: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
  size: 11,
};

export function AdminAnalyticsCharts({ data }: AdminAnalyticsChartsProps) {
  const dailyConfig: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: data.dailyBookings.map((d) => d.day.slice(5)),
      datasets: [
        {
          label: 'Confirmed bookings',
          data: data.dailyBookings.map((d) => d.confirmed),
          backgroundColor: '#172238',
          borderRadius: 4,
        },
        {
          label: 'Total bookings',
          data: data.dailyBookings.map((d) => d.total),
          backgroundColor: '#D9D4CB',
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#77736F', font: COMMON_FONT } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#77736F', font: COMMON_FONT } },
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1, color: '#77736F', font: COMMON_FONT },
          grid: { color: '#EFECE6' },
        },
      },
    },
  };

  const monthlyRevenueConfig: ChartConfiguration = {
    type: 'line',
    data: {
      labels: data.monthlyBookings.map((m) => m.month),
      datasets: [
        {
          label: 'Revenue (INR)',
          data: data.monthlyBookings.map((m) => Math.round(m.revenue)),
          borderColor: '#C87566',
          backgroundColor: 'rgba(200, 117, 102, 0.12)',
          fill: true,
          tension: 0.3,
          pointBackgroundColor: '#C87566',
          pointRadius: 4,
          yAxisID: 'y',
        },
        {
          label: 'Confirmed bookings',
          data: data.monthlyBookings.map((m) => m.confirmed),
          borderColor: '#172238',
          backgroundColor: '#172238',
          tension: 0.3,
          pointRadius: 3,
          yAxisID: 'y1',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#77736F', font: COMMON_FONT } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#77736F', font: COMMON_FONT } },
        y: {
          type: 'linear',
          position: 'left',
          beginAtZero: true,
          ticks: { color: '#77736F', font: COMMON_FONT },
          grid: { color: '#EFECE6' },
        },
        y1: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          ticks: { stepSize: 1, color: '#172238', font: COMMON_FONT },
          grid: { drawOnChartArea: false },
        },
      },
    },
  };

  const popularRoutesConfig: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: data.popularRoutes.map((r) => r.label),
      datasets: [
        {
          label: 'Confirmed bookings',
          data: data.popularRoutes.map((r) => r.bookings),
          backgroundColor: '#C87566',
          borderRadius: 4,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { stepSize: 1, color: '#77736F', font: COMMON_FONT },
          grid: { color: '#EFECE6' },
        },
        y: { grid: { display: false }, ticks: { color: '#172238', font: COMMON_FONT } },
      },
    },
  };

  const popularBusesConfig: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: data.popularBuses.map((b) =>
        b.label.length > 22 ? `${b.label.slice(0, 20)}…` : b.label,
      ),
      datasets: [
        {
          label: 'Revenue (INR)',
          data: data.popularBuses.map((b) => Math.round(b.revenue)),
          backgroundColor: '#172238',
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#77736F', font: COMMON_FONT } },
        y: {
          beginAtZero: true,
          ticks: { color: '#77736F', font: COMMON_FONT },
          grid: { color: '#EFECE6' },
        },
      },
    },
  };

  const passengerDemoConfig: ChartConfiguration = {
    type: 'doughnut',
    data: {
      labels: data.passengerAgeGroups.map((a) => a.label),
      datasets: [
        {
          data: data.passengerAgeGroups.map((a) => a.count),
          backgroundColor: ['#172238', '#C87566', '#77736F', '#D9D4CB'],
          borderColor: '#FFFFFF',
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { position: 'bottom', labels: { color: '#77736F', font: COMMON_FONT } },
      },
    },
  };

  const seatAvailabilityConfig: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: data.seatAvailabilityByBus.map((s) =>
        s.label.length > 18 ? `${s.label.slice(0, 16)}…` : s.label,
      ),
      datasets: [
        {
          label: 'Upcoming booked',
          data: data.seatAvailabilityByBus.map((s) => s.booked_upcoming),
          backgroundColor: '#C87566',
          borderRadius: 3,
        },
        {
          label: 'Available capacity',
          data: data.seatAvailabilityByBus.map((s) =>
            Math.max(0, s.operational - s.booked_upcoming),
          ),
          backgroundColor: '#D9D4CB',
          borderRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#77736F', font: COMMON_FONT } },
      },
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: '#77736F', font: COMMON_FONT } },
        y: {
          stacked: true,
          beginAtZero: true,
          ticks: { color: '#77736F', font: COMMON_FONT },
          grid: { color: '#EFECE6' },
        },
      },
    },
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Daily bookings"
          subtitle="Recent booking volume across confirmed and total reservations"
          config={dailyConfig}
        />
        <ChartCard
          title="Monthly bookings & revenue trends"
          subtitle="Monthly confirmed ticket count alongside INR revenue"
          config={monthlyRevenueConfig}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Popular routes"
          subtitle="Corridors ranked by confirmed passenger bookings"
          config={popularRoutesConfig}
        />
        <ChartCard
          title="Popular coaches by revenue"
          subtitle="Top-performing active coaches in Indian Rupees"
          config={popularBusesConfig}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5">
          <ChartCard
            title="Passenger age distribution"
            subtitle={`Confirmed travellers · ${data.passengerGenderStats
              .map((g) => `${g.label}: ${g.count}`)
              .join(' · ')}`}
            config={passengerDemoConfig}
          />
        </div>
        <div className="xl:col-span-7">
          <ChartCard
            title="Seat availability by coach"
            subtitle="Upcoming confirmed bookings against operational fleet capacity"
            config={seatAvailabilityConfig}
          />
        </div>
      </div>
    </div>
  );
}
