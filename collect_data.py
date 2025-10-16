import pandas as pd
import yfinance as yf
from datetime import datetime, timedelta
import requests

def get_sp500_tickers():
    """
    Scrapes Wikipedia for the list of S&P 500 tickers and their sectors.
    """
    url = 'https://en.wikipedia.org/wiki/List_of_S%26P_500_companies'
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    }
    response = requests.get(url, headers=headers)
    tables = pd.read_html(response.text)
    sp500_table = tables[0]
    sp500_table['Symbol'] = sp500_table['Symbol'].str.replace('.', '-', regex=False)
    return sp500_table

def filter_tickers_by_sector(sp500_table, sectors):
    """
    Filters the S&P 500 tickers by the given sectors.
    """
    return sp500_table[sp500_table['GICS Sector'].isin(sectors)]

def calculate_metrics(stock_data):
    """
    Calculates P/E ratio and volume growth for the given stock data.
    """
    processed_data = []

    for ticker, hist in stock_data.items():
        # Make index tz-naive to avoid join issues
        if hist.index.tz is not None:
            hist.index = hist.index.tz_localize(None)

        # Calculate Volume Growth
        hist['Volume Growth'] = hist['Volume'].pct_change()

        # Calculate P/E Ratio
        try:
            stock = yf.Ticker(ticker)

            # Get quarterly income statement
            q_income_stmt = stock.quarterly_income_stmt

            # Get shares outstanding
            shares_outstanding = stock.info.get('sharesOutstanding')

            if not q_income_stmt.empty and shares_outstanding:
                # Calculate TTM Net Income
                net_income = q_income_stmt.loc['Net Income']
                ttm_net_income = net_income.rolling(window=4).sum()

                # Calculate TTM EPS
                ttm_eps = ttm_net_income / shares_outstanding

                # Prepare TTM EPS data for joining
                ttm_eps.index = pd.to_datetime(ttm_eps.index)
                ttm_eps = ttm_eps.resample('M').ffill().rename('TTM EPS')

                # Join with historical data
                hist = hist.join(ttm_eps, how='left')
                hist['TTM EPS'] = hist['TTM EPS'].ffill()

                # Calculate P/E Ratio, avoiding division by zero
                hist['P/E Ratio'] = hist.apply(
                    lambda row: row['Close'] / row['TTM EPS'] if row['TTM EPS'] and row['TTM EPS'] != 0 else None,
                    axis=1
                )
            else:
                hist['P/E Ratio'] = None

        except Exception as e:
            print(f"Could not calculate P/E for {ticker}: {e}")
            hist['P/E Ratio'] = None

        hist['Ticker'] = ticker
        processed_data.append(hist)

    if not processed_data:
        return pd.DataFrame()

    return pd.concat(processed_data)

def get_stock_data(tickers, years=10):
    """
    Fetches historical monthly data for the given tickers.
    """
    end_date = datetime.now()
    start_date = end_date - timedelta(days=years * 365.25)

    all_data = {}
    for ticker in tickers:
        try:
            stock = yf.Ticker(ticker)
            hist = stock.history(start=start_date, end=end_date, interval='1mo')

            # Filter out companies with less than 10 years of data
            if len(hist) >= 120:
                all_data[ticker] = hist
        except Exception as e:
            print(f"Could not download data for {ticker}: {e}")

    return all_data

def main():
    """
    Main function to execute the data collection process.
    """
    print("Fetching list of S&P 500 companies...")
    sp500_table = get_sp500_tickers()

    sectors_to_include = ['Information Technology', 'Health Care']
    print(f"Filtering for sectors: {', '.join(sectors_to_include)}")
    filtered_tickers = filter_tickers_by_sector(sp500_table, sectors_to_include)

    tickers = filtered_tickers['Symbol'].tolist()
    print(f"Found {len(tickers)} tickers in the selected sectors.")

    print("Fetching historical data for the last 10 years...")
    stock_data = get_stock_data(tickers)

    print(f"Successfully fetched data for {len(stock_data)} companies with at least 10 years of history.")

    print("Calculating metrics...")
    final_data = calculate_metrics(stock_data)

    if not final_data.empty:
        # Save the combined data to a single CSV
        final_data.to_csv('sp500_data.csv')
        print("Saved the final data to sp500_data.csv")
    else:
        print("No data was processed.")


if __name__ == "__main__":
    main()